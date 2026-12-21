'use client'

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { api, ApiError } from '@/api/http'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import type { BeastLook } from '@/lib/starBeast'
import {
  advance,
  CHARGE,
  AMOUNTS,
  GOAL,
  POWERS,
  startPower,
  START_POWER,
  type Power,
  RUN_TASKS,
  RUN_BONUS,
  FLOOR,
  HZ,
  newRun,
  percent,
  runOdds,
  flightOdds,
  coinBoost,
  COIN_STEP,
  MAX_COIN_BOOST,
  runPrize,
  LOT_SIZE,
  type Receipt,
  type RunStats,
  type Ticket,
  type Trace,
} from '@/lib/jetRun'
import { DAILY } from '@/lib/starRewards'
import { PixelIcon } from './PixelIcon'
import { Garage, type GarageProps } from './Garage'
import { MILESTONES, rideById, handling, type Ride } from '@/lib/jetMounts'
import { createJetSound } from './jetSound'
import { runArt } from './runArt'
import './JetRun.css'

type Props = GarageProps & {
  userId: string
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
  revived: false,
  challenge: false,
}
const noop = () => {}
// A modal dialog also receives pointer events on its backdrop (desktop letterboxing).
const isFlightSurface = (target: EventTarget | null) =>
  target instanceof Element && !target.closest('button, a, .jr-garage, .jr-starter')

export function JetRun({ openGarage, userId, look, demo, onResult, close, account, busy, equipRide }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const control = useRef<{ gas: (value: boolean) => void; pause: () => void; retry: () => void; claim: () => void }>({
    gas: noop,
    pause: noop,
    retry: noop,
    claim: noop,
  })
  // Keep the in-flight simulation alive when a background wallet refresh replaces the look object.
  const [outfit] = useState(look)
  const [round, setRound] = useState(0)
  const [gear, setGear] = useState<Power>('rush')
  const currentGear = useRef(gear)
  const [phase, setPhase] = useState<Phase>('loading')
  const [stats, setStats] = useState<RunStats>(demo)
  const [hud, setHud] = useState(initial)
  const [result, setResult] = useState<Receipt>()
  const [error, setError] = useState('')
  const [retryable, setRetryable] = useState(false)
  const pointerId = useRef<number | null>(null)
  const [startCollection, setStartCollection] = useState(account)
  const [garage, setGarage] = useState(openGarage)
  const ride = rideById(account.ride)!
  const [practice, setPractice] = useState<Ride | null>(null)
  const [machine, setMachine] = useState(ride)
  const selected = useRef(ride)
  const guide = handling[machine.model]
  const inGarage = useRef(false)
  const [sound, setSound] = useState(true)
  const audible = useRef(true)
  const audio = useRef<ReturnType<typeof createJetSound> | null>(null)
  useEffect(() => {
    try {
      audible.current = localStorage.getItem('egohex.run.audio') !== 'off'
      setSound(audible.current)
    } catch {}
  }, [])
  const callbacks = useRef({ demo, onResult })
  useLayoutEffect(() => {
    callbacks.current = { demo, onResult }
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
      for (const name of ['gesturestart', 'gesturechange', 'dblclick', 'selectstart', 'contextmenu', 'dragstart'])
        el.removeEventListener(name, suppress)
      el.close()
      void audio.current?.close()
      audio.current = null
    }
  }, [])

  function enableAudio() {
    if (!audible.current || typeof AudioContext === 'undefined') return
    try {
      audio.current ??= createJetSound()
      audio.current.enable()
    } catch {
      setSound(false)
    }
  }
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
    let live = true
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
    const art = runArt(canvas.current!, outfit)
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
      if ((e.code !== 'Space' && e.code !== 'ArrowUp') || !['running', 'ready', 'paused'].includes(state)) return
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
        run = newRun(t.seed, vehicle.model)
        if (practice) {
          run.mounted = true
          run.y = vehicle.model === 'bike' || vehicle.model === 'mech' || vehicle.model === 'gravity' ? FLOOR : 127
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
      if (!receipt || receipt.claimed || !receipt.chance || state === 'claiming') return
      change('claiming')
      setError('')
      try {
        const reward = userId
          ? api<Receipt>(endpoint, { body: { action: 'claim', userId, id: ticket.id } })
          : { ...receipt, claimed: true, award: runPrize(receipt.chance, Math.floor(Math.random() * LOT_SIZE)) }
        const [r] = await Promise.all([
          reward,
          reduced ? undefined : new Promise<void>((resolve) => window.setTimeout(resolve, 760)),
        ])
        if (!live) return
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
      const trace: Trace = { id: ticket.id, ticks: run.tick, edges, starter: currentGear.current }
      try {
        let r: Receipt
        if (practice) {
          r = {
            meters: run.meters,
            coins: run.coins,
            totalCoins: startCollection.collectedCoins,
            rides: 0,
            best: 0,
            claimed: true,
            chance: 0,
          }
        } else if (userId) {
          r = await api<Receipt>(endpoint, { body: { action: 'finish', userId, trace } })
        } else {
          r = {
            meters: run.meters,
            coins: run.coins,
            totalCoins: startCollection.collectedCoins + run.coins,
            rides: run.rides,
            claimed: ticket.claimed,
            chance: flightOdds(run.meters, run.coins),
            ...(run.meters >= GOAL && ticket.best < GOAL ? { dailyFlight: DAILY.flight } : {}),
            best: Math.max(ticket.best, run.meters),
          }
        }
        if (!live) return
        receipt = r
        if (!practice) {
          if (MILESTONES.some((m) => m.goal <= r.totalCoins && !startCollection.skins.includes(m.id)))
            tone(523, 659, 784, 1047, 1568)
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
            power: run.power ? POWERS[run.power] + ' ' + Math.ceil((run.powerUntil - run.tick) / HZ) + 's' : '',
            notice:
              run.tick - run.revived < 68
                ? '险避复活！'
                : run.tick - run.mission < 63
                  ? '挑战达成 +' + RUN_BONUS + ' 金币'
                  : run.tick - run.nearAt < 37
                    ? run.near === 3
                      ? '复活就绪'
                      : '擦身而过 ×' + run.near
                    : '',
            near: run.near,
            revived: run.revived > 0,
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
        if (!practice && before < GOAL && run.meters >= GOAL) tone(523, 784, 1047)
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
    control.current = { gas, pause, claim: () => void claim(), retry: () => void (receipt ? claim() : settle()) }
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
  }, [userId, outfit, round, practice, startCollection])

  function fly(e: PointerEvent<HTMLElement>) {
    if (garage || (!ready && !playing && !paused) || !e.isPrimary || e.button !== 0 || !isFlightSurface(e.target))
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
  const input = { onPointerDown: fly, onPointerUp: release, onPointerCancel: release, onLostPointerCapture: release }
  const ready = phase === 'ready'
  const playing = phase === 'running'
  const paused = phase === 'paused'
  const finished = phase === 'finished'
  const claimed = !!practice || (result?.claimed ?? stats.claimed)
  const target = hud.meters >= GOAL
  const full = hud.charge === CHARGE
  const rolling = phase === 'claiming'
  const canDraw = finished && result && result.chance > 0 && !claimed
  const won = !!result?.award
  const chance = percent(result?.chance ?? flightOdds(hud.meters, hud.coins))
  const total = result?.totalCoins ?? startCollection.collectedCoins + hud.coins
  const unlocked =
    finished && !practice ? MILESTONES.filter((m) => m.goal <= total && !startCollection.skins.includes(m.id)) : []
  const nextSkin = MILESTONES.find((m) => m.goal > total && !account.skins.includes(m.id))
  const milestone = unlocked.length
    ? '新皮肤 · ' + unlocked.map((m) => m.name).join('、')
    : nextSkin
      ? '再收集 ' + (nextSkin.goal - total) + ' 金币解锁「' + nextSkin.name + '」'
      : '坐骑皮肤已集齐'
  const oddsDetail =
    '里程 ' + percent(runOdds(hud.meters)) + ' + 金币 ' + percent(coinBoost(hud.coins)) + ' = ' + chance
  function rewardHint() {
    if (practice) return hud.mounted && !finished ? guide.hint : '试驾 · 不计收益和纪录'
    if (playing && hud.mounted) return guide.hint
    if (finished || claimed) return milestone
    if (target) return oddsDetail
    if (ready) return GOAL + ' 米起抽 · 每 ' + COIN_STEP + ' 金币加 1% · 最多加 ' + MAX_COIN_BOOST + '%'
    const boost =
      hud.coins < COIN_STEP
        ? '再收集 ' + (COIN_STEP - hud.coins) + ' 枚加 1%'
        : '金币加成 +' + percent(coinBoost(hud.coins))
    return '离抽奖还差 ' + (GOAL - hud.meters) + ' 米 · ' + boost
  }
  const prizeTitle = won
    ? '获得 ' + result!.award + ' 火花'
    : result?.award === 0
      ? '本次未抽中'
      : result?.meters === 900
        ? '全程通关！'
        : result && result.meters > stats.best
          ? '新纪录！'
          : '本次飞行'
  const restart = () => {
    setHud(initial)
    pointerId.current = null
    setStartCollection(account)
    setError('')
    setResult(undefined)
    setRetryable(false)
    setPhase('loading')
    setRound((n) => n + 1)
  }
  const leaveGarage = (changed = false) => {
    setGarage(false)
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
      onCancel={(e) => {
        e.preventDefault()
        if (garage) {
          if (!busy) leaveGarage()
        } else if (playing) control.current.pause()
        else if (!rolling) close()
      }}
    >
      {garage && (
        <Garage
          account={account}
          initialRide={unlocked.at(-1)?.id}
          busy={busy}
          equipRide={equipRide}
          close={leaveGarage}
          tryRide={(r) => {
            setPractice(r)
            setGarage(false)
            restart()
          }}
        />
      )}
      <header inert={garage}>
        <strong>
          <PixelIcon name="game" />
          小喷友快跑
        </strong>
        {(practice || !userId) && <small>{practice ? '试驾' : '试玩'}</small>}
        <span />
        {(ready || (practice && paused) || (finished && !canDraw && !error)) && (
          <button type="button" className="jr-garage-btn" onClick={() => setGarage(true)}>
            坐骑车库
          </button>
        )}
        <button type="button" aria-label={sound ? '关闭音效' : '开启音效'} aria-pressed={sound} onClick={toggleAudio}>
          <PixelIcon name={sound ? 'speaker' : 'muted'} />
        </button>
        {playing && (
          <button type="button" aria-label="暂停" onClick={() => control.current.pause()}>
            <PixelIcon name="pause" />
          </button>
        )}
        <button type="button" aria-label="退出跑酷" disabled={rolling || phase === 'settling'} onClick={close}>
          <PixelIcon name="close" />
        </button>
      </header>
      <div className="jr-hud">
        <div>
          <b>{hud.meters}</b> 米
        </div>
        <div className="jr-money">
          <i />
          {hud.coins} 金币
          {playing && !practice && !claimed && hud.coins >= COIN_STEP && (
            <small className="jr-bonus">+{percent(coinBoost(hud.coins))}</small>
          )}
        </div>
        {hud.mounted && (
          <div className="jr-mount-time">
            {machine.name} · {guide.action}
          </div>
        )}
        <div className="jr-charge" aria-label={'护盾能量 ' + hud.charge + ' / ' + CHARGE}>
          {Array.from({ length: CHARGE }, (_, i) => (
            <i key={i} className={i < hud.charge ? 'lit' : ''} />
          ))}
          {full ? '护盾就绪' : '护盾'}
        </div>
        <div className="jr-best">最佳 {Math.max(result?.best ?? stats.best, hud.meters)} 米</div>
      </div>
      <div className="jr-screen">
        <canvas
          ref={canvas}
          aria-label="按住上升，松开下降。避开红色电网和追击弹，收集金币和晶体，飞进能量舱骑乘。"
        />
        {ready && (
          <div className="jr-intro">
            <b>{practice ? machine.name + ' · 试驾' : '小喷友快跑'}</b>
            <span>JET PAL　★　SKY RUN</span>
            <small>{practice ? guide.action + ' · ' + guide.hold : '任意处按住上升 · 松开下降'}</small>
          </div>
        )}
        {ready && !practice && (
          <div role="group" aria-label="免费开局道具" className="jr-starter">
            <span>开局任选</span>
            {(Object.keys(START_POWER) as Power[]).map((key) => (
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
        {playing && (hud.notice || hud.power) && <div className="jr-buff">{hud.notice || hud.power}</div>}
        {(paused || finished || error || rolling || phase === 'settling') && (
          <div className={'jr-card' + (won ? ' won' : '')} role="status">
            <strong>
              {paused
                ? '已暂停'
                : error
                  ? '无法完成操作'
                  : rolling
                    ? '抽取中…'
                    : !result
                      ? '结算中…'
                      : practice
                        ? '试驾结束'
                        : prizeTitle}
            </strong>
            {!error && (
              <b>
                {rolling ? (
                  <span className="jr-spin" aria-hidden="true">
                    {AMOUNTS.map((_, i) => (
                      <PixelIcon name="star" key={i} />
                    ))}
                  </span>
                ) : (
                  <>
                    {won && <PixelIcon name="star" />}
                    {hud.meters} 米 · {hud.coins} 金币
                  </>
                )}
              </b>
            )}
            <span>
              {error ||
                (paused
                  ? '按住任意位置或空格继续'
                  : practice
                    ? '试驾不计入收益和纪录'
                    : rolling
                      ? oddsDetail
                      : !result
                        ? '正在核对里程'
                        : won
                          ? userId
                            ? '已存入火花余额'
                            : '已存入试玩余额'
                          : claimed
                            ? '今日抽取机会已用完'
                            : target
                              ? '中奖率 · ' + oddsDetail
                              : '再飞 ' + (GOAL - hud.meters) + ' 米就能参与抽奖')}
            </span>
            {paused && (
              <small>
                {RUN_TASKS} · +{RUN_BONUS} 金币
              </small>
            )}
            {!rolling && (paused || finished) && (
              <small>
                {result?.rides ? '骑乘 ' + result.rides + ' 次 · ' : ''}险避 {hud.near} 次 ·{' '}
                {hud.revived ? '已复活' : hud.near >= 3 ? '复活就绪' : '满 3 次自动复活一次'}
              </small>
            )}
            {finished && hud.challenge && <small>已含挑战奖励 {RUN_BONUS} 金币</small>}
            {result?.dailyFlight && !rolling && (
              <small>
                今日首次飞满 {GOAL} 米 · 已得 {result.dailyFlight} 火花
              </small>
            )}
            {!practice && result?.award != null && !rolling && !error && <small>{oddsDetail}</small>}
            {canDraw && <small>每天仅一次，未中也计次 · 中奖后各档概率</small>}
            {canDraw && (
              <div className="jr-odds">
                {AMOUNTS.map((n, i) => (
                  <div key={i}>
                    <b>
                      {i + 1} <PixelIcon name="star" />
                    </b>
                    {n / 10}%
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {playing && !hud.notice && hud.meters >= GOAL && hud.meters < GOAL + 15 && !claimed && (
          <div className="jr-target">已达标 · 里程和金币提升中奖率</div>
        )}
      </div>
      <footer inert={garage}>
        <div className={'jr-reward' + (target ? ' met' : '') + (unlocked.length ? ' jr-new' : '')}>
          <PixelIcon name={!practice && (finished || claimed) ? 'game' : 'star'} />
          <span>
            {!userId && !practice ? '试玩 · ' : ''}
            {rewardHint()}
          </span>
          {!practice && (
            <i
              style={{
                width:
                  (finished || claimed
                    ? nextSkin
                      ? (100 * total) / nextSkin.goal
                      : 100
                    : Math.min(100, (100 * hud.meters) / GOAL)) + '%',
              }}
            />
          )}
        </div>
        {canDraw || rolling ? (
          <button type="button" className="sb-main" disabled={rolling} onClick={() => control.current.claim()}>
            <PixelIcon name="star" />
            {rolling ? '抽取中…' : '立即抽取火花'}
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
        ) : finished || paused || error ? (
          <button type="button" className="jr-back" onClick={close}>
            返回小喷友
          </button>
        ) : (
          <p>
            {hud.mounted
              ? practice
                ? '试驾不计入收益和纪录 · 暂停可换车'
                : '撞毁后弹出 · 险避 3 次自动复活一次'
              : '任意处按住或按空格 · P 暂停 · 3 枚晶体充盾'}
          </p>
        )}
      </footer>
    </dialog>
  )
}
