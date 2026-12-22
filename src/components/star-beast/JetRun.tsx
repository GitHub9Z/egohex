'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { api, ApiError } from '@/api/http'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import type { BeastLook } from '@/lib/starBeast'
import {
  advance,
  HANDS,
  SUITS,
  RANKS,
  METRE,
  guarding,
  rushing,
  TRACKS,
  GOAL,
  POWERS,
  startPower,
  START_POWER,
  type Starter,
  isRunCheckpoint,
  flightCredit,
  settleFlight,
  FLOOR,
  HZ,
  newRun,
  runOdds,
  runPrize,
  LOT_SIZE,
  type Receipt,
  type RunStats,
  type Ticket,
  type Trace,
} from '@/lib/jetRun'
import { createJetInput } from '@/lib/jetInput'
import { activeSkill, CHARGE, SKILLS, type Action, type Command } from '@/lib/jetSkills'
import { DAILY } from '@/lib/starRewards'
import { BAG_SIZE, canExtract, cargoFor, EXIT_ALERT, EXIT_SPAN, exitOpen, exitDirection } from '@/lib/jetLoot'
import { treasure, type TreasureId } from '@/lib/treasures'
import { Relic } from './TreasureVault'
import { SparkSlots } from './SparkSlots'
import { PixelIcon } from './PixelIcon'
import { Garage, type GarageProps } from './Garage'
import { RIDES, dragonSkin, FAMILIES, handling, type Ride } from '@/lib/jetMounts'
import { createJetSound } from './jetSound'
import { runArt } from './runArt'
import './JetRun.css'

// Heavy 6×9 numerals stay legible when a portrait phone rotates the game.
const digits = [
  'M1 0h4v1h1v7H5v1H1V8H0V1h1z M2 2v5h2V2z',
  'M2 0h2v7h2v2H0V7h2V3H0V1h2z',
  'M0 0h5v1h1v4H5v1H2v1h4v2H0V5h1V4h3V2H0z',
  'M0 0h5v1h1v3H5v1h1v3H5v1H0V7h4V5H1V3h3V2H0z',
  'M0 0h2v4h2V0h2v9H4V6H0z',
  'M0 0h6v2H2v1h3v1h1v4H5v1H0V7h4V5H0z',
  'M1 0h5v2H2v1h3v1h1v4H5v1H1V8H0V1h1z M2 5v2h2V5z',
  'M0 0h6v4H5v2H4v3H2V5h1V3h1V2H0z',
  'M1 0h4v1h1v3H5v1h1v3H5v1H1V8H0V5h1V4H0V1h1z M2 2v1h2V2z M2 5v2h2V5z',
  'M1 0h4v1h1v7H5v1H0V7h4V6H1V5H0V1h1z M2 2v2h2V2z',
]
function Score({ value }: { value: string }) {
  const decimal = value.indexOf('.')
  const width = value.length * 7 - 1 - (decimal >= 0 ? 4 : 0)
  return (
    <svg
      className="jr-number"
      role="img"
      aria-label={value}
      viewBox={'0 0 ' + width + ' 9'}
      style={{ width: width / 10 + 'em' }}
      fill="currentColor"
    >
      {Array.from(value, (digit, i) => (
        <path
          key={i}
          fillRule="evenodd"
          transform={'translate(' + (i * 7 - (decimal >= 0 && i > decimal ? 4 : 0)) + ' 0)'}
          d={digit === '.' ? 'M0 7h2v2H0z' : digits[Number(digit)]}
        />
      ))}
    </svg>
  )
}

type Props = GarageProps & {
  userId: string
  openVault: () => void
  tasks: () => void
  openGarage: boolean
  look: BeastLook
  demo: RunStats
  onResult: (result: Receipt) => void
  close: () => void
}
type Phase =
  | 'loading'
  | 'ready'
  | 'running'
  | 'confirming'
  | 'paused'
  | 'falling'
  | 'settling'
  | 'claiming'
  | 'finished'
  | 'error'
const endpoint = '/api/pet/run'
const initial = {
  meters: 0,
  hand: [] as number[],
  reveal: [] as number[],
  rank: -1,
  boost: 0,
  guarding: false,
  coins: 0,
  mounted: false,
  notice: '',
  fatalMissile: false,
  energy: 0,
  active: false,
  dropped: false,
  powerId: '',
  power: '',
  near: 0,
  shield: false,
  slot: false,
  slotFlash: false,
  bag: [] as TreasureId[],
  find: null as { label: string; id: TreasureId } | null,
  exitIn: Infinity,
  movingExit: false,
  exitLeft: 0,
  direction: '',
  missed: false,
  challenge: false,
}
const noop = () => {}
function currentDemoDay<T extends RunStats>(stats: T): T {
  const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
  return stats.runDate === date
    ? stats
    : { ...stats, runDate: date, dailyUnits: 0, dailyBonus: 0, claimed: false }
}
// A modal dialog also receives pointer events on its backdrop (desktop letterboxing).
const isFlightSurface = (target: EventTarget | null) =>
  target instanceof Element && !target.closest('button, a, .jr-garage, .jr-starter, .jr-tracks')

export function JetRun({
  openVault,
  tasks,
  openGarage,
  userId,
  look,
  demo,
  onResult,
  close,
  account,
  busy,
  equipRide,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const control = useRef<{
    choose: (track: number) => void
    gas: (value: boolean, source: number | string) => void
    pause: () => void
    retry: () => void
    command: (cmd: Command) => void
    decideExit: (leave: boolean) => void
    claim: () => void
    end: () => void
  }>({
    choose: noop,
    gas: noop,
    pause: noop,
    retry: noop,
    command: noop,
    decideExit: noop,
    claim: noop,
    end: noop,
  })
  // Keep the in-flight simulation alive when a background wallet refresh replaces the look object.
  const [outfit] = useState(look)
  const [round, setRound] = useState(0)
  const [track, setTrack] = useState(0)
  const selectedTrack = useRef(0)
  const [checkpoint, setCheckpoint] = useState<Receipt>()
  const [stopped, setStopped] = useState(0)
  const [outcome, setOutcome] = useState<number>()
  const [gear, setGear] = useState<Starter>('rush')
  const currentGear = useRef(gear)
  const [phase, setPhase] = useState<Phase>('loading')
  const [stats, setStats] = useState<RunStats>(demo)
  const [hud, setHud] = useState(initial)
  const [result, setResult] = useState<Receipt>()
  const [error, setError] = useState('')
  const [retryable, setRetryable] = useState(false)
  const tap = useRef({ key: '', at: 0 })
  const [completed, setCompleted] = useState(false)
  const [milestoneDismissed, setMilestoneDismissed] = useState(false)
  const milestone = completed && !milestoneDismissed
  const [waitingForGarage, setWaitingForGarage] = useState(openGarage)
  const [garage, setGarage] = useState(openGarage)
  const skins = useRef(account.skins)
  const [practice, setPractice] = useState<Ride | null>(null)
  const [machine, setMachine] = useState<Ride>(RIDES[0])
  const guide = handling[machine.model]
  const inGarage = useRef(false)
  const [sound, setSound] = useState(() => {
    try {
      return localStorage.getItem('egohex.run.audio') !== 'off'
    } catch {
      return true
    }
  })
  const audible = useRef(sound)
  const audio = useRef<ReturnType<typeof createJetSound> | null>(null)
  const callbacks = useRef({ demo, onResult, close })
  useLayoutEffect(() => {
    callbacks.current = { demo, onResult, close }
    currentGear.current = gear
    skins.current = account.skins
    inGarage.current = garage
  })
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    if (!inGarage.current) canvas.current?.focus({ preventScroll: true })
    // Restrict Safari's native long-press, double-tap and pinch gestures to the playfield.
    const suppress = (e: Event) => {
      if (e.cancelable) e.preventDefault()
    }
    const blockGameTouch = (e: TouchEvent) => {
      if (isFlightSurface(e.target)) suppress(e)
    }
    el.addEventListener('touchstart', blockGameTouch, { passive: false })
    el.addEventListener('touchmove', blockGameTouch, { passive: false })
    for (const name of [
      'gesturestart',
      'gesturechange',
      'dblclick',
      'selectstart',
      'contextmenu',
      'dragstart',
    ])
      el.addEventListener(name, suppress)
    const onTurn = () => control.current.pause()
    window.addEventListener('orientationchange', onTurn)
    return () => {
      window.removeEventListener('orientationchange', onTurn)
      el.removeEventListener('touchstart', blockGameTouch)
      el.removeEventListener('touchmove', blockGameTouch)
      for (const name of [
        'gesturestart',
        'gesturechange',
        'dblclick',
        'selectstart',
        'contextmenu',
        'dragstart',
      ])
        el.removeEventListener(name, suppress)
      el.close()
      void audio.current?.close()
      audio.current = null
    }
  }, [])

  const enableAudio = useCallback(() => {
    if (!audible.current || typeof AudioContext === 'undefined') return
    try {
      audio.current ??= createJetSound(outfit.back)
      audio.current.enable()
    } catch {
      setSound(false)
    }
  }, [outfit.back])
  function tone(...notes: number[]) {
    audio.current?.tone(...notes)
  }
  function toggleAudio() {
    const enabled = !audible.current
    audible.current = enabled
    setSound(enabled)
    try {
      localStorage.setItem('egohex.run.audio', enabled ? 'on' : 'off')
    } catch {}
    if (enabled) {
      enableAudio()
      tone(523, 784)
    } else {
      audio.current?.close()
      audio.current = null
    }
  }

  useEffect(() => {
    if (waitingForGarage) return
    let live = true
    let from = 0
    const queue: Trace[] = []
    let saving: Promise<void> | undefined
    let launching: Promise<boolean> | undefined
    async function flush() {
      if (launching && !(await launching)) throw Error('起飞确认失败，请重新开局')
      while (queue.length && live) {
        const r = await api<Receipt>(endpoint, { body: { action: 'checkpoint', userId, trace: queue[0] } })
        if (!live) return
        setCheckpoint(r)
        queue.shift()
        if (r.dailyFlight) setCompleted(true)
      }
    }
    function save() {
      if (!userId) {
        if (run.meters >= GOAL && ticket.best < GOAL) setCompleted(true)
        return
      }
      queue.push({
        id: ticket.id,
        track: run.track,
        from,
        ticks: run.tick,
        edges: edges.splice(0),
        actions: actions.splice(0),
        starter: currentGear.current,
      })
      from = run.tick
      if (!saving)
        saving = flush()
          .catch(() => {})
          .finally(() => {
            saving = undefined
          })
    }
    let frame = 0,
      previous = 0,
      remainder = 0,
      crashAt = 0
    let state: Phase = 'loading'
    const inputs = createJetInput()
    let fallTimer = 0
    let vehicle: Ride = practice ?? RIDES[0]
    let ticket: Ticket
    let receipt: Receipt | undefined
    let extracting = false
    let run = newRun(0)
    const edges: number[] = []
    const actions: Action[] = []
    function command(cmd: Command) {
      if (state === 'running') inputs.enqueue(cmd, run.tick)
    }
    let art = runArt(canvas.current!, { ...outfit, scene: TRACKS[selectedTrack.current].scene })
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    function change(p: Phase) {
      if (p !== 'running') audio.current?.quiet()
      state = p
      setPhase(p)
    }
    function paint(now: number) {
      const idle = state === 'loading' || state === 'ready' || (!run.tick && state === 'error')
      const time = idle ? (reduced ? 1 : Math.floor(now * 0.06) + 1) : 0
      const fade = run.ended ? (reduced ? 78 : Math.min(78, Math.max(0, (now - crashAt) * 0.06))) : 0
      // Give immediate flame feedback on high-refresh displays, even between physics steps.
      const thrust = state === 'running' && (inputs.thrust || run.tapped === run.tick)
      art.draw(run, thrust, time, fade, vehicle, state === 'running' ? remainder : 1)
    }
    const resize = new ResizeObserver(() => {
      art.resize()
      paint(performance.now())
    })
    resize.observe(canvas.current!)
    function gas(on: boolean, source: number | string) {
      if (on) enableAudio()
      if (on && (state === 'ready' || state === 'paused')) {
        if (state === 'ready' && !practice) {
          startPower(run, currentGear.current)
          if (userId) {
            launching = api(endpoint, {
              body: { action: 'launch', userId, id: ticket.id, track: run.track },
            }).then(
              () => true,
              () => false,
            )
            void launching.then((ok) => {
              if (!ok && live && state === 'running') {
                pause()
                fail(Error('网络异常，起飞未确认，请重新开局'))
              }
            })
          }
        }
        change('running')
        previous = performance.now()
        tone(392, 587)
        schedule()
      }
      if (state === 'running') inputs.set(source, on, run)
    }
    function pause(reason: 'paused' | 'confirming' = 'paused') {
      if (state !== 'running') return
      inputs.clear()
      tap.current = { key: '', at: 0 }
      change(reason)
    }
    function hide() {
      if (document.hidden) pause()
    }
    function decideExit(leave: boolean) {
      if (state !== 'confirming') return
      if (leave && canExtract(run)) {
        extracting = true
        tone(523, 784, 1047, 1568)
        void settle()
        return
      }
      // Discard partial and catch-up frames from before the decision.
      previous = performance.now()
      remainder = 0
      change('running')
      schedule()
    }
    function key(e: KeyboardEvent) {
      if (inGarage.current) return
      if (e.code === 'KeyF' && e.type === 'keydown' && !e.repeat) command(['skill'])
      if (state === 'confirming' && e.repeat && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault()
      if (e.code === 'KeyP' && e.type === 'keydown' && !e.repeat) pause()
      if ((e.code !== 'Space' && e.code !== 'ArrowUp') || !['running', 'ready', 'paused'].includes(state))
        return
      e.preventDefault()
      if (!e.repeat) gas(e.type === 'keydown', e.code)
    }
    function fail(err: unknown, settling = false) {
      if (!live) return
      setRetryable(settling && (!(err instanceof ApiError) || err.status >= 500))
      setError(
        err instanceof Error && (err instanceof ApiError || err.message.includes('起飞'))
          ? err.message
          : '网络中断，请重试',
      )
      change('error')
    }
    async function start() {
      try {
        const t =
          userId && !practice
            ? await api<Ticket>(endpoint, { body: { action: 'start', userId } })
            : {
                ...currentDemoDay(callbacks.current.demo),
                seed: crypto.getRandomValues(new Uint32Array(1))[0],
                id: 'demo',
              }
        if (!live) return
        ticket = t
        setMachine(vehicle)
        run = newRun(t.seed, practice?.model, selectedTrack.current, !practice)
        if (practice) {
          run.rides = 1
          run.mounted = true
          run.y =
            vehicle.model === 'bike' || vehicle.model === 'mech' || vehicle.model === 'gravity' ? FLOOR : 127
          setHud({ ...initial, mounted: true })
        }
        setStats(t)
        change('ready')
        paint(performance.now())
      } catch (err) {
        fail(err)
      }
    }
    async function claim() {
      if (!receipt?.slot || receipt.claimed || !receipt.odds.length || state === 'claiming') return
      change('claiming')
      enableAudio()
      tone(330, 494, 659)
      setError('')
      setStopped(0)
      setOutcome(undefined)
      const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))
      try {
        const reward = userId
          ? api<Receipt>(endpoint, { body: { action: 'claim', userId, id: ticket.id } })
          : { ...receipt, claimed: true, award: runPrize(receipt.odds, Math.floor(Math.random() * LOT_SIZE)) }
        const [r] = await Promise.all([reward, reduced ? undefined : delay(680)])
        if (!live) return
        setOutcome(r.award)
        if (!reduced)
          for (let i = 1; i <= 3; i++) {
            setStopped(i)
            tone(392 + i * 110)
            await delay(i === 3 ? 210 : 315)
            if (!live) return
          }
        receipt = r
        callbacks.current.onResult(r)
        if (r.award) tone(523, 659, 784, 1047, 1318)
        else tone(392, 262)
        setResult(r)
        change('finished')
      } catch (err) {
        fail(err, true)
      }
    }
    async function settle() {
      if (!live || state === 'settling') return
      // Submit the frozen trace immediately. Let the crash play before any
      // result card, even when the server responds in a single frame.
      const falling = run.crashed && !reduced && performance.now() - crashAt < 1300
      change(falling ? 'falling' : 'settling')
      const landed = falling
        ? new Promise<void>((resolve) => {
            fallTimer = window.setTimeout(
              () => {
                if (live) change('settling')
                resolve()
              },
              Math.max(0, 1300 - (performance.now() - crashAt)),
            )
          })
        : undefined
      setError('')
      const trace: Trace = {
        id: ticket.id,
        track: run.track,
        ticks: run.tick,
        from,
        actions,
        edges,
        starter: currentGear.current,
        exit: !run.crashed,
        ...(extracting ? { extract: true } : {}),
      }
      try {
        let r: Receipt
        if (practice) {
          r = {
            meters: run.meters,
            coins: run.coins,
            sparks: 0,
            gross: 0,
            share: 0,
            rides: 0,
            best: 0,
            claimed: true,
            track: run.track,
            dailyUnits: ticket.dailyUnits,
            dailyBonus: ticket.dailyBonus,
            runDate: ticket.runDate,
            dayStartMeters: 0,
            bonus: 0,
            slot: false,
            odds: [],
          }
        } else if (userId) {
          await saving
          await flush()
          if (!live) return
          r = await api<Receipt>(endpoint, { body: { action: 'finish', userId, trace } })
          if (r.dailyFlight) setCompleted(true)
        } else {
          const day = currentDemoDay(ticket)
          r = {
            meters: run.meters,
            coins: run.coins,
            ...settleFlight(flightCredit(run.meters, run.coins, run.track, day)).receipt,
            track: run.track,
            rides: run.rides,
            claimed: false,
            cargo: cargoFor(run, extracting),
            slot: run.slotAt > 0,
            odds: run.slotAt > 0 ? runOdds(run.meters) : [],
            ...(run.meters >= GOAL && ticket.best < GOAL ? { dailyFlight: DAILY.flight } : {}),
            best: Math.max(ticket.best, run.meters),
          }
        }
        await landed
        if (!live) return
        receipt = r
        if (!practice) {
          callbacks.current.onResult(r)
        }
        setResult(r)
        change('finished')
      } catch (err) {
        await landed
        fail(err, true)
      }
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(loop)
    }
    function loop(now: number) {
      frame = 0
      if (state === 'running') {
        remainder += (Math.max(0, Math.min(120, now - previous)) * HZ) / 1000
        previous = now
        const before = run.meters,
          shield = run.shield,
          acted = run.acted,
          energy = run.energy,
          power = run.power,
          lastPickup = run.pickup,
          lastSlot = run.slotAt,
          lastFound = run.hunt?.revealed,
          lastDirection = run.hunt && exitDirection(run.hunt, run.y, run.tick),
          boosted = rushing(run),
          coins = run.coins,
          rides = run.rides,
          lastBlast = run.blast,
          riding = run.mounted
        let atExit = false
        while (remainder >= 1 && !run.ended) {
          const held = inputs.sample(run.pressed)
          if (held !== run.pressed) edges.push(run.tick)
          const action = inputs.act(run)
          if (action) actions.push(action)
          advance(run, held)
          if (run.boarded === run.tick) {
            vehicle = dragonSkin(run.model, skins.current, run.dragonSeed)
            setMachine(vehicle)
          }
          if (!run.ended && !practice && (run.tick === run.goalTick || isRunCheckpoint(run.tick, run.track)))
            save()
          audio.current?.step(run)
          remainder--
          // Stop on the first contact, including at low render rates and on checkpoint ticks.
          if (!practice && run.hunt?.entered === run.tick) {
            atExit = true
            pause('confirming')
            break
          }
        }
        if (
          run.ended ||
          before !== run.meters ||
          shield !== run.shield ||
          acted !== run.acted ||
          power !== run.power ||
          (energy !== CHARGE && run.energy === CHARGE) ||
          lastPickup !== run.pickup ||
          lastSlot !== run.slotAt ||
          atExit ||
          lastFound !== run.hunt?.revealed ||
          (run.hunt &&
            run.hunt.exit - run.meters <= EXIT_ALERT &&
            lastDirection !== exitDirection(run.hunt, run.y, run.tick)) ||
          boosted !== rushing(run) ||
          coins !== run.coins ||
          lastBlast !== run.blast ||
          rides !== run.rides ||
          riding !== run.mounted
        )
          setHud({
            energy: run.energy,
            active: !!activeSkill(run),
            dropped: run.tick - run.discarded < 39,
            powerId: run.power ?? '',
            meters: run.meters,
            hand: [...run.hand],
            reveal: run.tick - run.dealt < 65 ? run.lastHand : [],
            rank: run.handRank,
            boost: Math.max(0, Math.ceil((run.rushEnd - run.scroll) / METRE)),
            guarding: guarding(run),
            coins: run.coins,
            mounted: run.mounted,
            power: run.power
              ? (run.power === 'stream' ? '跟随粉星 ×3' : POWERS[run.power]) +
                ' ' +
                Math.ceil((run.powerUntil - run.tick) / HZ) +
                's'
              : '',
            fatalMissile: run.crashed && run.gates[run.next].kind === 'rocket',
            notice:
              run.blocked && run.tick - run.blast < 45
                ? { fire: '龙息拦截', rush: '冲锋破弹', shield: '护盾抵挡', mount: '召龙保护' }[run.blocked]
                : run.mounted && run.tick - run.boarded < 100
                  ? FAMILIES[vehicle.model] + ' · ' + handling[vehicle.model].action
                  : run.tick - run.nearBonus < 68
                    ? '险避连击 · +6 金币'
                    : run.tick - run.mission < 63
                      ? '连击奖励！'
                      : run.tick - run.nearAt < 37
                        ? '擦身而过 ×' + run.near
                        : '',
            near: run.near,
            shield: run.shield,
            slot: run.slotAt > 0,
            bag: run.hunt ? [...run.hunt.bag] : [],
            find:
              run.hunt?.skipped && run.tick - run.hunt.revealed < 83
                ? { label: '满包未收', id: run.hunt.skipped }
                : run.hunt?.latest && run.tick - run.hunt.found < 83
                  ? { label: run.hunt.replaced ? '替换为' : '拾取', id: run.hunt.latest }
                  : null,
            direction: run.hunt ? exitDirection(run.hunt, run.y, run.tick) : '',
            movingExit: !!run.hunt?.moving,
            missed: !!run.hunt && run.tick - run.hunt.missed < 70,
            exitIn: run.hunt && !run.hunt.entered ? run.hunt.exit - run.meters : Infinity,
            exitLeft: run.hunt && exitOpen(run.hunt, run.meters) ? run.hunt.exit + EXIT_SPAN - run.meters : 0,
            slotFlash: run.slotAt > 0 && run.tick - run.slotAt < 88,
            challenge: run.mission > 0,
          })
        if (rides !== run.rides) tone(440, 659, 880, 1318)
        else if (riding && !run.mounted) tone(220, 165, 98)
        else if (lastBlast !== run.blast) tone(1175, 659, 392)
        if (shield !== run.shield) {
          if (run.shield) tone(659, 784, 988)
          else tone(440, 220)
        }
        if (run.ended) {
          inputs.clear()
          crashAt = now
          if (run.crashed) tone(294, 196, 98)
          else tone(523, 784, 1047)
          void settle()
        }
      }
      paint(now)
      if (
        state === 'running' ||
        (!reduced && (state === 'ready' || state === 'loading' || (run.ended && now - crashAt < 1320)))
      )
        schedule()
    }
    control.current = {
      choose: (id) => {
        if (state !== 'ready' || practice || selectedTrack.current === id) return
        selectedTrack.current = id
        setTrack(id)
        run = newRun(ticket.seed, undefined, id)
        art = runArt(canvas.current!, { ...outfit, scene: TRACKS[id].scene })
        art.resize()
        paint(performance.now())
        enableAudio()
        tone(440 + id * 110, 659 + id * 110)
      },
      gas,
      pause: () => pause(),
      end: () => {
        if (state === 'paused' && run.tick) void settle()
        else if (!run.tick) callbacks.current.close()
      },
      command,
      decideExit,
      claim: () => void claim(),
      retry: () => void (receipt ? claim() : settle()),
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    const blur = () => pause()
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', hide)
    const timer = window.setTimeout(() => void start(), 0)
    schedule()
    return () => {
      live = false
      window.clearTimeout(timer)
      window.clearTimeout(fallTimer)
      cancelAnimationFrame(frame)
      resize.disconnect()
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', blur)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [userId, outfit, round, practice, waitingForGarage, enableAudio])

  function fly(e: PointerEvent<HTMLElement>) {
    if (garage || (!ready && !playing && !paused) || e.button !== 0 || !isFlightSurface(e.target)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    control.current.gas(true, e.pointerId)
  }
  function release(e: PointerEvent<HTMLElement>) {
    control.current.gas(false, e.pointerId)
  }
  const input = {
    onPointerDown: fly,
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  }
  function discard(cmd: Command, label: string) {
    const key = JSON.stringify(cmd)
    return {
      'aria-label': label + '，双击丢弃',
      title: '双击丢弃' + label,
      onClick: () => {
        if (!playing) return
        const now = performance.now()
        if (tap.current.key === key && now - tap.current.at < 330) {
          control.current.command(cmd)
          tap.current = { key: '', at: 0 }
        } else tap.current = { key, at: now }
      },
    }
  }
  const skill = SKILLS[machine.model]
  const ready = phase === 'ready'
  const playing = phase === 'running'
  const paused = phase === 'paused'
  const confirming = phase === 'confirming'
  const continueButton = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (confirming) continueButton.current?.focus({ preventScroll: true })
    else if (playing) canvas.current?.focus({ preventScroll: true })
  }, [confirming, playing])
  const finished = phase === 'finished'
  const rolling = phase === 'claiming'
  const cargo = result?.cargo
  const approaching = hud.exitIn <= EXIT_ALERT
  const gateName = hud.movingExit ? '移动门' : '绿门'
  const found = hud.find && treasure(hud.find.id)
  const bagPrice = hud.bag.reduce((sum, id) => sum + treasure(id).price, 0) / 10000
  const canDraw = finished && result?.slot && result.odds.length > 0 && !result.claimed
  const slots = canDraw || rolling || (finished && result?.award != null) ? result : undefined
  const earnings =
    result ??
    settleFlight(flightCredit(hud.meters, hud.coins, track, checkpoint ?? stats, checkpoint), checkpoint)
      .receipt
  const sparks = earnings.sparks.toFixed(4)
  const leader = stats.records?.[track]
  const shared = leader && !leader.mine
  useEffect(() => {
    if (!completed) return
    tone(523, 784, 1047)
    const timer = window.setTimeout(() => setMilestoneDismissed(true), 3200)
    return () => window.clearTimeout(timer)
  }, [completed])
  const restart = () => {
    setHud(initial)
    tap.current = { key: '', at: 0 }
    setCompleted(false)
    setMilestoneDismissed(false)
    setError('')
    setResult(undefined)
    setCheckpoint(undefined)
    setOutcome(undefined)
    setStopped(0)
    setRetryable(false)
    setPhase('loading')
    setRound((n) => n + 1)
  }
  const leaveGarage = (changed = false) => {
    if (waitingForGarage) {
      close()
      return
    }
    setGarage(false)
    setWaitingForGarage(false)
    if (practice || (ready && changed)) {
      setPractice(null)
      restart()
    }
  }
  return (
    <dialog
      ref={dialog}
      className="jr"
      {...input}
      aria-label="小喷友快跑"
      data-phase={phase}
      data-garage={garage}
      onCancel={(e) => {
        e.preventDefault()
        if (garage) {
          if (!busy) leaveGarage()
        } else if (confirming) control.current.decideExit(false)
        else if (playing) control.current.pause()
        else if (paused && !practice) control.current.end()
        else if (!rolling && phase !== 'settling' && phase !== 'falling') close()
      }}
    >
      {garage && (
        <Garage
          account={account}
          initialRide={practice?.id}
          busy={busy}
          equipRide={equipRide}
          close={leaveGarage}
          tryRide={(r) => {
            setWaitingForGarage(false)
            setPractice(r)
            setGarage(false)
            restart()
          }}
        />
      )}
      <header inert={garage || confirming}>
        <strong className="jr-live">
          <b className="jr-meters">
            <Score value={String(hud.meters)} />
            <small>米</small>
          </b>
          {practice ? (
            '试飞'
          ) : (
            <b className="jr-sparks" key={hud.coins}>
              <PixelIcon name="star" />
              <Score value={sparks} />
              <small>{result ? '到账' : '火花'}</small>
            </b>
          )}
        </strong>
        <span />
        {(ready || (practice && paused) || (finished && !canDraw && !error)) && (
          <button type="button" className="jr-garage-btn" onClick={() => setGarage(true)}>
            龙骑商店
          </button>
        )}
        <button
          type="button"
          aria-label={sound ? '关闭音效' : '开启音效'}
          aria-pressed={sound}
          onClick={toggleAudio}
        >
          <PixelIcon name={sound ? 'speaker' : 'muted'} />
        </button>
        {playing && (
          <button type="button" aria-label="暂停" onClick={() => control.current.pause()}>
            <PixelIcon name="pause" />
          </button>
        )}
        <button
          type="button"
          aria-label="退出跑酷"
          disabled={rolling || phase === 'settling' || phase === 'falling'}
          onClick={() => {
            if (playing) control.current.pause()
            else if (paused && !practice) control.current.end()
            else close()
          }}
        >
          <PixelIcon name="close" />
        </button>
      </header>
      <div className="jr-hud" inert={confirming}>
        {!practice && (ready || finished || rolling) ? (
          <div className="jr-slot-guide">
            <b className="jr-slot-badge">777</b>
            {ready
              ? '拾取后结算开奖'
              : result?.slot
                ? result.claimed
                  ? '本局已开奖'
                  : '老虎机已解锁'
                : '本局未拾取'}
          </div>
        ) : (
          <>
            <div className="jr-hand" aria-label="当前手牌">
              {[0, 1, 2].map((i) => {
                const card = hud.hand[i]
                const suit = Math.floor(card / 13)
                return (
                  <button
                    key={i}
                    type="button"
                    className="jr-drop"
                    disabled={card === undefined || !playing}
                    {...discard(
                      ['card', i, card],
                      card === undefined ? '空位' : '手牌 ' + RANKS[card % 13] + SUITS[suit],
                    )}
                  >
                    <b data-red={suit % 2 === 1} data-empty={card === undefined}>
                      {card === undefined ? '·' : RANKS[card % 13] + SUITS[suit]}
                    </b>
                  </button>
                )
              })}
            </div>
            {hud.slot && (
              <button type="button" className="jr-drop" {...discard(['slot'], '老虎机')}>
                <b className="jr-slot-badge">777</b>
              </button>
            )}
            {hud.shield && (
              <button type="button" className="jr-drop jr-guard" {...discard(['shield'], '护盾')}>
                <svg viewBox="0 0 18 20" width="19" height="21" fill="currentColor" aria-hidden>
                  <path d="M9 0L17 3V10L15 14L9 20L3 14L1 10V3Z" />
                  <path d="M8 4h2v4h4v2h-4v4H8v-4H4V8h4Z" fill="#124454" />
                </svg>
                护盾
              </button>
            )}
          </>
        )}
      </div>
      <div className="jr-screen" inert={confirming}>
        <canvas
          ref={canvas}
          tabIndex={-1}
          aria-label="按住上升，松开下降。避开电网和导弹，收集金币，凑齐三张牌自动无敌冲刺。吃问号骰子随机召唤一条龙。捡到 777 后可在结算时摇老虎机。满能量点大招或按 F，双击手牌或物品丢弃。对齐守卫自动射击，碰破彩泡揭晓宝物，水花等级从低到高为绿、蓝、紫、金、红。带着宝物飞进绿门，暂停后选择撤离或继续飞。部分绿门会上下移动。"
        />
        {playing && hud.power && (
          <button className="jr-pow" type="button" {...discard(['power', hud.powerId], hud.power)}>
            {hud.power}
          </button>
        )}
        {playing && hud.mounted && (
          <button
            type="button"
            className="jr-ult"
            data-full={hud.energy === CHARGE}
            style={{ color: skill.color }}
            title={skill.hint}
            aria-label={skill.name + '，' + skill.hint + '，按 F 释放'}
            disabled={hud.energy !== CHARGE}
            onPointerDown={(e) => {
              if (e.button === 0) control.current.command(['skill'])
            }}
            onClick={(e) => {
              // Keyboard and assistive technology activation have no pointer down.
              if (!e.detail) control.current.command(['skill'])
            }}
          >
            <b>{skill.name}</b>{' '}
            {hud.active
              ? '释放中'
              : hud.energy === CHARGE
                ? '释放 F'
                : Math.floor((hud.energy * 100) / CHARGE) + '%'}
            <i style={{ transform: 'scaleX(' + hud.energy / CHARGE + ')' }} />
          </button>
        )}
        {playing && hud.dropped && <span className="jr-discarded">已丢弃</span>}
        {ready && !practice && (
          <div className="jr-tracks" role="group" aria-label="选择赛道">
            {TRACKS.map((option, i) => (
              <button
                type="button"
                key={option.scene}
                onClick={() => control.current.choose(i)}
                aria-pressed={track === i}
              >
                <b>{option.name}</b>
                <small>
                  {option.difficulty} · 火花 ×{option.rate}
                </small>
                <span className="jr-leader" title={stats.records?.[i]?.name}>
                  {stats.records?.[i] && (
                    <svg
                      aria-label="纪录保持者"
                      role="img"
                      viewBox="0 0 12 12"
                      width="13"
                      height="13"
                      fill="currentColor"
                      shapeRendering="crispEdges"
                    >
                      <path d="M0 2h2v2h2V2h1V1h2v1h1v2h2V2h2v5h-1v1H1V7H0zM1 9h10v2H1z" />
                    </svg>
                  )}
                  {stats.records?.[i] ? (
                    <>
                      <span>{stats.records[i]?.mine ? '我' : stats.records[i]?.name}</span>
                      <b>{stats.records[i]?.meters} 米</b>
                    </>
                  ) : (
                    '暂无纪录'
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
        {ready && practice && (
          <div className="jr-intro">
            <b>{machine.name} · 试飞</b>
            <span>JET PAL　★　SKY RUN</span>
            <small>
              {guide.action} · {guide.hold}
            </small>
          </div>
        )}
        {ready && !practice && (
          <div role="group" aria-label="免费开局道具" className="jr-starter">
            <span>开局任选</span>
            {(Object.keys(START_POWER) as Starter[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === gear}
                onClick={() => {
                  setGear(key)
                  enableAudio()
                  tone(880, 1175)
                }}
              >
                {POWERS[key]} {START_POWER[key]}s
              </button>
            ))}
          </div>
        )}
        {playing && !practice && hud.bag.length > 0 && (approaching || hud.missed) && (
          <div className="jr-exit-alert" role="status">
            {hud.missed
              ? '错过绿门 · 等下一扇'
              : (hud.direction ? hud.direction + ' 对准' : '已对准') +
                gateName +
                (hud.exitIn > 0 ? ' · ' + hud.exitIn + ' 米' : ' · 余 ' + hud.exitLeft + ' 米')}
          </div>
        )}
        {playing && hud.slotFlash && (
          <div className="jr-goal jr-slot-found" role="status">
            <b className="jr-slot-badge">777</b> 结算时可摇一次
          </div>
        )}
        {milestone && playing && !hud.slotFlash && !hud.reveal.length && !hud.boost && (
          <div role="status" className="jr-goal">
            <PixelIcon name="check" />
            任务完成 · 飞满 100 米　回任务页领取
          </div>
        )}
        {playing && !hud.slotFlash && (hud.boost > 0 || hud.reveal.length > 0) && (
          <div
            className="jr-poker-win"
            key={hud.reveal.join('-')}
            data-big={hud.rank >= 2 && !!hud.reveal.length}
            role="status"
          >
            {hud.reveal.length > 0 && (
              <div className="jr-hand">
                {hud.reveal.map((card) => {
                  const suit = Math.floor(card / 13)
                  return (
                    <b key={card} data-red={suit % 2 === 1}>
                      {RANKS[card % 13]}
                      {SUITS[suit]}
                    </b>
                  )
                })}
              </div>
            )}
            {HANDS[hud.rank]?.name} ·{' '}
            {hud.reveal.length
              ? (hud.boost ? '无敌冲刺 ' : '已冲刺 ') + HANDS[hud.rank]?.meters
              : '剩余 ' + hud.boost}{' '}
            米
          </div>
        )}
        {phase === 'falling' && hud.fatalMissile && <div className="jr-buff">导弹命中</div>}
        {playing && !hud.slotFlash && !milestone && !hud.boost && !hud.reveal.length && hud.notice && (
          <div className="jr-buff">{hud.notice}</div>
        )}
        {slots && (
          <SparkSlots
            result={slots}
            rolling={rolling}
            stopped={stopped}
            outcome={outcome}
            spin={() => control.current.claim()}
          />
        )}
        {!slots && (paused || finished || error || phase === 'settling') && (
          <div className="jr-card" role="status">
            <strong>
              {paused
                ? '已暂停'
                : error
                  ? '无法完成操作'
                  : !result
                    ? '结算中…'
                    : practice
                      ? '试飞结束'
                      : cargo
                        ? cargo.extracted
                          ? '撤离成功'
                          : '宝物遗失'
                        : result.meters > stats.best
                          ? '个人新纪录！'
                          : '本局结算'}
            </strong>
            {!error && (
              <b>
                {hud.meters} 米{!practice && ' · ' + sparks + ' 火花'}
              </b>
            )}
            {!error && !practice && (paused || cargo) && hud.bag.length > 0 && (
              <div className="jr-relics">
                {hud.bag.map((id, i) => (
                  <Relic id={id} key={i} />
                ))}
              </div>
            )}
            <span>
              {error ||
                (paused
                  ? hud.bag.length
                    ? '按住继续 · 直接结束会遗失宝物'
                    : '按住任意位置或空格继续'
                  : practice
                    ? '试飞不计收益'
                    : !result
                      ? '核对飞行记录中'
                      : cargo
                        ? cargo.extracted
                          ? '已带回 ' + cargo.items.length + ' 件 · 可展示或出售'
                          : '未撤离 · 火花正常到账'
                        : '捡到 777 可在结算时开奖')}
            </span>
          </div>
        )}
      </div>
      {confirming && (
        <div className="jr-exit-shade">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="jr-exit-title"
            aria-describedby="jr-exit-hint"
            className="jr-exit-choice"
          >
            <h2 id="jr-exit-title">带宝撤离？</h2>
            <div className="jr-relics">
              {hud.bag.map((id, i) => (
                <Relic id={id} key={i} />
              ))}
            </div>
            <strong>
              {hud.bag.length} 件宝物 · 估值 {bagPrice} 火花
            </strong>
            <p id="jr-exit-hint">继续飞要等下一扇门，坠毁会丢失宝物</p>
            <div className="jr-exit-actions">
              <button ref={continueButton} type="button" onClick={() => control.current.decideExit(false)}>
                继续飞
              </button>
              <button type="button" onClick={() => control.current.decideExit(true)}>
                确认撤离
              </button>
            </div>
          </section>
        </div>
      )}
      <footer inert={garage || confirming}>
        <div className="jr-reward">
          {practice ? (
            '试飞 · 不计收益'
          ) : finished || rolling ? (
            <div className="jr-statement">
              <b>
                {cargo
                  ? (cargo.extracted ? '带回 ' : '遗失 ') + cargo.items.length + ' 件'
                  : ' ' + result!.meters + ' 米'}{' '}
                · 到账 {sparks} 火花
              </b>
              <small>
                总额 {result!.gross.toFixed(4)} · {shared ? '纪录分成' : '系统回收'} 5%（
                {result!.share.toFixed(4)}）
              </small>
            </div>
          ) : (playing || paused) && hud.bag.length ? (
            <div className="jr-cargo">
              <div className="jr-relics">
                {hud.bag.map((id, i) => (
                  <button
                    key={i}
                    type="button"
                    className="jr-drop"
                    {...discard(['item', i, id], treasure(id).tier + '色 · ' + treasure(id).name)}
                  >
                    <Relic id={id} />
                  </button>
                ))}
              </div>
              <div>
                <b>
                  {hud.bag.length}/{BAG_SIZE} · 估值 {bagPrice} 火花
                </b>
                <small style={found ? { color: found.color } : undefined}>
                  {hud.find && found
                    ? hud.find.label + ' · ' + found.tier + '色' + found.name
                    : approaching
                      ? '飞进' + gateName + '后选择是否撤离'
                      : hud.bag.length === BAG_SIZE
                        ? '满包自动保留最贵 6 件'
                        : '双击丢弃 · 坠毁会遗失'}
                </small>
              </div>
            </div>
          ) : playing || paused ? (
            hud.mounted ? (
              (hud.guarding ? '召龙保护中 · ' : '') + guide.hint
            ) : hud.boost ? (
              '无敌冲刺 · 剩余 ' + hud.boost + ' 米'
            ) : (
              '对齐守卫开火 · 碰破彩泡揭宝'
            )
          ) : ready ? (
            <>
              <div className="jr-statement">
                <b>按住上升 · 松开下降 · 拾骰召龙</b>
                <small>碰破彩泡揭宝 · 飞进绿门后选择是否撤离</small>
              </div>
              <strong>集三张牌冲刺 · 双击丢牌或物品</strong>
            </>
          ) : phase === 'settling' ? (
            '结算中…'
          ) : null}
        </div>
        {canDraw || rolling ? (
          <button
            type="button"
            className="sb-main"
            disabled={rolling}
            onClick={() => control.current.claim()}
          >
            <PixelIcon name="star" />
            {rolling ? '开奖中…' : '拉杆开奖'}
          </button>
        ) : finished || error ? (
          <button
            type="button"
            className="sb-main"
            onClick={() => (error && retryable ? control.current.retry() : restart())}
          >
            <PixelIcon name="refresh" />
            {error ? (retryable ? '重试' : '重新开始') : '再玩一局'}
          </button>
        ) : null}
        {canDraw ? (
          <button type="button" className="jr-back" onClick={restart}>
            放弃并再跑
          </button>
        ) : paused && !practice ? (
          <button type="button" className="sb-main" onClick={() => control.current.end()}>
            {hud.bag.length ? '放弃宝物并结算' : '结束并结算'}
          </button>
        ) : finished && cargo?.extracted ? (
          <button type="button" className="jr-back" onClick={openVault}>
            查看展示柜
          </button>
        ) : finished || paused || error ? (
          <button
            type="button"
            className="jr-back"
            onClick={finished && !practice && (completed || result?.dailyFlight) ? tasks : close}
          >
            {finished && !practice && (completed || result?.dailyFlight) ? '去领任务奖励' : '返回小喷友'}
          </button>
        ) : (
          <p>{practice ? guide.hint : playing && hud.mounted ? guide.hint : '金币增加火花 · P 暂停'}</p>
        )}
      </footer>
    </dialog>
  )
}
