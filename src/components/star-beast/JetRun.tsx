'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { api, ApiError } from '@/api/http'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import type { BeastLook } from '@/lib/starBeast'
import {
  advance,
  CHARGE,
  TRACKS,
  DAILY_RUN_UNITS,
  dayUnits,
  nextRecord,
  GOAL,
  POWERS,
  startPower,
  START_POWER,
  type Starter,
  isRunCheckpoint,
  FLIGHT_TICK,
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
import { DAILY } from '@/lib/starRewards'
import { SparkSlots } from './SparkSlots'
import { PixelIcon } from './PixelIcon'
import { Garage, type GarageProps } from './Garage'
import { rideById, handling, type Ride } from '@/lib/jetMounts'
import { createJetSound } from './jetSound'
import { runArt } from './runArt'
import './JetRun.css'

type Props = GarageProps & {
  userId: string
  tasks: () => void
  openGarage: boolean
  look: BeastLook
  demo: RunStats
  onResult: (result: Receipt) => void
  close: () => void
}
type Phase = 'loading' | 'ready' | 'running' | 'paused' | 'settling' | 'claiming' | 'finished' | 'error'
const endpoint = '/api/pet/run'
const initial = {
  meters: 0,
  charge: 0,
  coins: 0,
  mounted: false,
  notice: '',
  power: '',
  near: 0,
  shieldUsed: false,
  challenge: false,
}
const noop = () => {}
// A modal dialog also receives pointer events on its backdrop (desktop letterboxing).
const isFlightSurface = (target: EventTarget | null) =>
  target instanceof Element && !target.closest('button, a, .jr-garage, .jr-starter, .jr-tracks')

export function JetRun({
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
    gas: (value: boolean) => void
    pause: () => void
    retry: () => void
    claim: () => void
    end: () => void
  }>({
    choose: noop,
    gas: noop,
    pause: noop,
    retry: noop,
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
  const pointerId = useRef<number | null>(null)
  const [completed, setCompleted] = useState(false)
  const [milestone, setMilestone] = useState<'task' | number>()
  const lastBonus = useRef(0)
  const [waitingForGarage, setWaitingForGarage] = useState(openGarage)
  const [garage, setGarage] = useState(openGarage)
  const ride = rideById(account.ride)!
  const [practice, setPractice] = useState<Ride | null>(null)
  const [machine, setMachine] = useState(ride)
  const selected = useRef(ride)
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
    selected.current = ride
    inGarage.current = garage
  })
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    // Restrict Safari's native long-press, double-tap and pinch gestures to the playfield.
    const suppress = (e: Event) => {
      if (e.cancelable) e.preventDefault()
    }
    const blockGameTouch = (e: TouchEvent) => {
      if (isFlightSurface(e.target)) suppress(e)
    }
    el.addEventListener('touchstart', blockGameTouch, { passive: false })
    el.addEventListener('touchmove', blockGameTouch, { passive: false })
    for (const name of ['gesturestart', 'gesturechange', 'dblclick', 'selectstart', 'contextmenu', 'dragstart'])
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
    async function flush() {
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
        if (run.tick === FLIGHT_TICK && ticket.best < GOAL) setCompleted(true)
        return
      }
      queue.push({
        id: ticket.id,
        track: run.track,
        from,
        ticks: run.tick,
        edges: edges.splice(0),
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
    let down = false,
      held = false,
      tap = false
    let vehicle = practice ?? selected.current
    let ticket: Ticket
    let receipt: Receipt | undefined
    let run = newRun(0)
    const edges: number[] = []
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
      const fade = run.ended ? Math.min(30, Math.floor((now - crashAt) * 0.06)) : 0
      art.draw(run, down, time, fade, vehicle, state === 'running' ? remainder : 1)
    }
    const resize = new ResizeObserver(() => {
      art.resize()
      paint(performance.now())
    })
    resize.observe(canvas.current!)
    const keys = new Set<string>()
    let pointer = false
    function gas(on: boolean, source = 'pointer') {
      if (source === 'pointer') pointer = on
      else if (on) keys.add(source)
      else keys.delete(source)
      on = pointer || keys.size > 0
      if (on) enableAudio()
      if (on && (state === 'ready' || state === 'paused')) {
        if (state === 'ready' && !practice) startPower(run, currentGear.current)
        change('running')
        previous = performance.now()
        tone(392, 587)
        schedule()
      }
      if (state !== 'running') return
      if (on && !down) tap = true
      down = on
    }
    function pause() {
      if (state !== 'running') return
      keys.clear()
      pointerId.current = null
      gas(false)
      tap = false
      change('paused')
    }
    function hide() {
      if (document.hidden) pause()
    }
    function key(e: KeyboardEvent) {
      if (inGarage.current) return
      if (e.code === 'KeyP' && e.type === 'keydown' && !e.repeat) pause()
      if ((e.code !== 'Space' && e.code !== 'ArrowUp') || !['running', 'ready', 'paused'].includes(state))
        return
      e.preventDefault()
      if (!e.repeat) gas(e.type === 'keydown', e.code)
    }
    function fail(err: unknown, settling = false) {
      if (!live) return
      setRetryable(settling && (!(err instanceof ApiError) || err.status >= 500))
      setError(err instanceof ApiError ? err.message : '网络中断，请重试')
      change('error')
    }
    async function start() {
      try {
        const t =
          userId && !practice
            ? await api<Ticket>(endpoint, { body: { action: 'start', userId } })
            : {
                ...callbacks.current.demo,
                seed: crypto.getRandomValues(new Uint32Array(1))[0],
                id: 'demo',
                ride: vehicle.id,
              }
        if (!live) return
        ticket = t
        vehicle = rideById(t.ride)!
        setMachine(vehicle)
        run = newRun(t.seed, vehicle.model, selectedTrack.current)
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
      if (!receipt || receipt.claimed || !receipt.odds.length || state === 'claiming') return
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
      change('settling')
      setError('')
      const trace: Trace = {
        id: ticket.id,
        track: run.track,
        ticks: run.tick,
        from,
        edges,
        starter: currentGear.current,
        exit: !run.crashed,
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
            odds: [],
          }
        } else if (userId) {
          await saving
          await flush()
          if (!live) return
          r = await api<Receipt>(endpoint, { body: { action: 'finish', userId, trace } })
          if (r.dailyFlight) setCompleted(true)
        } else {
          r = {
            meters: run.meters,
            coins: run.coins,
            ...settleFlight(flightCredit(run.meters, run.coins, run.track, ticket)).receipt,
            track: run.track,
            rides: run.rides,
            claimed: ticket.claimed,
            odds: runOdds(run.meters),
            ...(run.meters >= GOAL && ticket.best < GOAL ? { dailyFlight: DAILY.flight } : {}),
            best: Math.max(ticket.best, run.meters),
          }
        }
        if (!live) return
        receipt = r
        if (!practice) {
          callbacks.current.onResult(r)
        }
        setResult(r)
        change('finished')
      } catch (err) {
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
          charge = run.charge,
          coins = run.coins,
          rides = run.rides,
          lastBlast = run.blast,
          riding = run.mounted
        while (remainder >= 1 && !run.ended) {
          const input = tap || down
          tap = false
          if (held !== input) {
            held = input
            edges.push(run.tick)
          }
          advance(run, held)
          if (!run.ended && !practice && isRunCheckpoint(run.tick, run.track)) save()
          audio.current?.step(run)
          remainder--
        }
        if (
          run.ended ||
          before !== run.meters ||
          charge !== run.charge ||
          coins !== run.coins ||
          riding !== run.mounted
        )
          setHud({
            meters: run.meters,
            charge: run.charge,
            coins: run.coins,
            mounted: run.mounted,
            power: run.power
              ? (run.power === 'stream' ? '跟随粉星 ×3' : POWERS[run.power]) +
                ' ' +
                Math.ceil((run.powerUntil - run.tick) / HZ) +
                's'
              : '',
            notice:
              run.tick - run.nearBonus < 68
                ? '险避连击 · +6 光点'
                : run.tick - run.mission < 63
                  ? '连击奖励！'
                  : run.tick - run.nearAt < 37
                    ? '擦身而过 ×' + run.near
                    : '',
            near: run.near,
            shieldUsed: run.shieldUsed,
            challenge: run.mission > 0,
          })
        if (rides !== run.rides) tone(440, 659, 880, 1318)
        else if (riding && !run.mounted) tone(220, 165, 98)
        else if (lastBlast !== run.blast) tone(1175, 659, 392)
        if (charge !== run.charge) {
          if (!run.charge) tone(440, 220)
          else if (run.charge === CHARGE) tone(659, 784, 988)
          else tone(784, 988)
        }
        if (run.ended) {
          keys.clear()
          pointerId.current = null
          gas(false)
          crashAt = now
          if (run.crashed) tone(294, 196, 98)
          else tone(523, 784, 1047)
          void settle()
        }
      }
      paint(now)
      if (
        state === 'running' ||
        (!reduced && (state === 'ready' || state === 'loading' || (run.ended && now - crashAt < 520)))
      )
        schedule()
    }
    control.current = {
      choose: (id) => {
        if (state !== 'ready' || practice || selectedTrack.current === id) return
        selectedTrack.current = id
        setTrack(id)
        run = newRun(ticket.seed, vehicle.model, id)
        art = runArt(canvas.current!, { ...outfit, scene: TRACKS[id].scene })
        art.resize()
        paint(performance.now())
        enableAudio()
        tone(440 + id * 110, 659 + id * 110)
      },
      gas,
      pause,
      end: () => {
        if (state === 'paused' && run.tick) void settle()
        else if (!run.tick) callbacks.current.close()
      },
      claim: () => void claim(),
      retry: () => void (receipt ? claim() : settle()),
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', pause)
    document.addEventListener('visibilitychange', hide)
    const timer = window.setTimeout(() => void start(), 0)
    schedule()
    return () => {
      live = false
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      resize.disconnect()
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', pause)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [userId, outfit, round, practice, waitingForGarage, enableAudio])

  function fly(e: PointerEvent<HTMLElement>) {
    if (
      garage ||
      (!ready && !playing && !paused) ||
      !e.isPrimary ||
      e.button !== 0 ||
      !isFlightSurface(e.target)
    )
      return
    pointerId.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    control.current.gas(true)
  }
  function release(e: PointerEvent<HTMLElement>) {
    if (e.pointerId !== pointerId.current) return
    pointerId.current = null
    control.current.gas(false)
  }
  const input = {
    onPointerDown: fly,
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  }
  const ready = phase === 'ready'
  const playing = phase === 'running'
  const paused = phase === 'paused'
  const finished = phase === 'finished'
  const claimed = !!practice || (result?.claimed ?? stats.claimed)
  const target = hud.meters >= GOAL
  const full = hud.charge === CHARGE
  const rolling = phase === 'claiming'
  const canDraw = finished && result && result.odds.length > 0 && !claimed
  const slots = canDraw || rolling || (finished && result?.award != null) ? result : undefined
  const earnings = result ?? flightCredit(hud.meters, hud.coins, track, checkpoint ?? stats, checkpoint)
  const sparks = result ? String(result.sparks) : earnings.sparks.toFixed(4)
  const leader = stats.records?.[track]
  const shared = leader && !leader.mine
  const todayUnits = dayUnits(earnings)
  const baseFull = todayUnits >= DAILY_RUN_UNITS
  const tier = nextRecord(track, earnings.dailyBonus)
  const next =
    !baseFull && tier ? { ...tier, extra: Math.min(tier.extra, (DAILY_RUN_UNITS - todayUnits) / 10000) } : null
  const distance = hud.meters - earnings.dayStartMeters
  const bonus = practice ? 0 : earnings.bonus
  useEffect(() => {
    const extra = Math.round((bonus - lastBonus.current) * 10000) / 10000
    lastBonus.current = bonus
    if (extra < 0 || (!extra && !completed)) return
    if (extra > 0) tone(659, 988, 1318, 1568)
    else tone(523, 784, 1047)
    setMilestone(extra || 'task')
    const timer = window.setTimeout(() => setMilestone(undefined), extra ? 2100 : 3200)
    return () => window.clearTimeout(timer)
  }, [bonus, completed])
  const current = TRACKS[track]
  const restart = () => {
    setHud(initial)
    pointerId.current = null
    setCompleted(false)
    setMilestone(undefined)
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
    if (practice || (ready && (changed || machine.id !== ride.id))) {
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
        } else if (playing) control.current.pause()
        else if (paused && !practice) control.current.end()
        else if (!rolling && phase !== 'settling') close()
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
      <header inert={garage}>
        <strong className="jr-live">
          <PixelIcon name="star" />
          {practice ? '试驾' : (result ? '到账 ' : '') + sparks + ' 火花'}
        </strong>
        <span />
        {(ready || (practice && paused) || (finished && !canDraw && !error)) && (
          <button type="button" className="jr-garage-btn" onClick={() => setGarage(true)}>
            坐骑商店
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
          disabled={rolling || phase === 'settling'}
          onClick={() => {
            if (playing) control.current.pause()
            else if (paused && !practice) control.current.end()
            else close()
          }}
        >
          <PixelIcon name="close" />
        </button>
      </header>
      <div className="jr-hud">
        {!practice && (ready || finished || rolling) ? (
          <div className="jr-daily">
            今日总额{' '}
            <strong>
              {todayUnits / 10000}/{DAILY_RUN_UNITS / 10000}
            </strong>
            {baseFull ? '已满' : '扣 5% 后取整'}
          </div>
        ) : (
          <>
            {hud.mounted && (
              <span>
                {machine.name} · {guide.action}
              </span>
            )}
            <div className="jr-charge">
              {!hud.shieldUsed && <progress value={hud.charge} max={CHARGE} aria-label="单次护盾充能" />}
              {hud.shieldUsed ? '护盾已用' : full ? '护盾就绪' : '护盾 ' + hud.charge + '/' + CHARGE}
            </div>
          </>
        )}
      </div>
      <div className="jr-screen">
        <canvas
          ref={canvas}
          aria-label="按住上升，松开下降。避开红色电网和追击弹，收集火花和晶体，飞进能量舱骑乘。"
        />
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
            <b>{machine.name} · 试驾</b>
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
        {milestone === 'task' && playing && (
          <div role="status" className="jr-goal">
            <PixelIcon name="check" />
            任务完成 · 飞满 100 米　回任务页领取
          </div>
        )}
        {playing && typeof milestone === 'number' && (
          <div role="status" className="jr-goal jr-record">
            <PixelIcon name="star" />
            单局里程奖 +{Number(milestone.toFixed(4))} 火花
          </div>
        )}
        {playing && milestone == null && (hud.notice || hud.power) && (
          <div className="jr-buff">{hud.notice || hud.power}</div>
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
                      ? '试驾结束'
                      : result.meters > stats.best
                        ? '个人新纪录！'
                        : '本局结算'}
            </strong>
            {!error && (
              <b>
                {hud.meters} 米{!practice && ' · ' + sparks + ' 火花'}
              </b>
            )}
            <span>
              {error ||
                (paused
                  ? '按住任意位置或空格继续'
                  : practice
                    ? '试驾不计收益'
                    : !result
                      ? '核对飞行记录中'
                      : claimed
                        ? '今日已开奖'
                        : !target
                          ? '满 100 米可开奖'
                          : '')}
            </span>
          </div>
        )}
      </div>
      <footer inert={garage}>
        <div className="jr-reward">
          {practice ? (
            '试驾 · 不计收益'
          ) : finished || rolling ? (
            <div className="jr-statement">
              <b>
                {result!.meters} 米 · 总额 {result!.gross} · 到账 {result!.sparks}
              </b>
              <small>
                {shared ? '纪录分成' : '系统回收'} 5% · {result!.share} 火花 · 余款取整
              </small>
            </div>
          ) : next && (playing || paused) ? (
            <>
              <div className="jr-progress">
                {distance} / {next.meters} 米 <strong>里程奖 +{next.extra} 火花</strong>
                <i style={{ width: (distance / next.meters) * 100 + '%' }} />
              </div>
              {playing && hud.mounted && <span>{guide.hint}</span>}
            </>
          ) : playing || paused ? (
            hud.mounted ? (
              guide.hint
            ) : baseFull ? (
              '今日跑酷收益已满'
            ) : (
              current.name + ' · 里程奖已满，基础火花继续累计'
            )
          ) : ready ? (
            <>
              <div className="jr-statement">
                <b>按住上升 · 松开下降</b>
                <small>{shared ? '纪录保持者分成 5%' : '系统回收 5%'} · 余款向下取整</small>
              </div>
              <strong>
                {next
                  ? '单局 ' + next.meters + ' 米 · 里程奖 +' + next.extra + ' 火花'
                  : baseFull
                    ? '今日跑酷收益已满'
                    : '今日里程奖已满'}
              </strong>
            </>
          ) : phase === 'settling' ? (
            '结算中…'
          ) : null}
        </div>
        {canDraw || rolling ? (
          <button type="button" className="sb-main" disabled={rolling} onClick={() => control.current.claim()}>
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
            保留机会再跑
          </button>
        ) : paused && !practice ? (
          <button type="button" className="sb-main" onClick={() => control.current.end()}>
            结束并结算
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
          <p>{practice ? guide.hint : '空格上升 · P 暂停'}</p>
        )}
      </footer>
    </dialog>
  )
}
