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
  HZ,
  newRun,
  percent,
  runOdds,
  runPrize,
  LOT_SIZE,
  type Receipt,
  type RunStats,
  type Ticket,
  type Trace,
} from '@/lib/jetRun'
import { PixelIcon } from './PixelIcon'
import { runArt } from './runArt'
import './JetRun.css'

type Props = {
  userId: string
  look: BeastLook
  demo: RunStats
  onResult: (result: Receipt) => void
  close: () => void
}
type Phase = 'loading' | 'ready' | 'running' | 'paused' | 'settling' | 'claiming' | 'finished' | 'error'
const endpoint = '/api/pet/run'
const initial = { meters: 0, charge: 0 }
const noop = () => {}

export function JetRun({ userId, look, demo, onResult, close }: Props) {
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
  const [phase, setPhase] = useState<Phase>('loading')
  const [stats, setStats] = useState<RunStats>(demo)
  const [hud, setHud] = useState(initial)
  const [result, setResult] = useState<Receipt>()
  const [error, setError] = useState('')
  const [retryable, setRetryable] = useState(false)
  const [pressing, setPressing] = useState(false)
  const [sound, setSound] = useState(false)
  const audio = useRef<AudioContext | null>(null)
  const callbacks = useRef({ demo, onResult })
  useLayoutEffect(() => {
    callbacks.current = { demo, onResult }
  })
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => {
      el.close()
      void audio.current?.close()
      audio.current = null
    }
  }, [])

  function tone(...notes: number[]) {
    const a = audio.current
    if (!a || a.state !== 'running') return
    notes.forEach((freq, index) => {
      const osc = a.createOscillator()
      const gain = a.createGain()
      const at = a.currentTime + index * 0.082
      osc.type = 'square'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.028, at)
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.11)
      osc.connect(gain).connect(a.destination)
      osc.start(at)
      osc.stop(at + 0.12)
    })
  }

  useEffect(() => {
    let live = true
    let frame = 0,
      previous = 0,
      remainder = 0,
      crashAt = 0
    let state: Phase = 'loading'
    let down = false,
      held = false
    let ticket: Ticket
    let receipt: Receipt | undefined
    let run = newRun(0)
    const edges: number[] = []
    const art = runArt(canvas.current!, outfit)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    function change(p: Phase) {
      state = p
      setPhase(p)
    }
    function paint(now: number) {
      const idle = state === 'loading' || state === 'ready' || (!run.tick && state === 'error')
      const time = idle ? (reduced ? 1 : Math.floor(now * 0.06) + 1) : 0
      const fade = run.ended ? Math.min(30, Math.floor((now - crashAt) * 0.06)) : 0
      art.draw(run, down, time, fade)
    }
    const resize = new ResizeObserver(() => {
      art.resize()
      paint(performance.now())
    })
    resize.observe(canvas.current!)
    function gas(on: boolean) {
      if (on && (state === 'ready' || state === 'paused')) {
        change('running')
        previous = performance.now()
        tone(392, 587)
        schedule()
      }
      if (state !== 'running') return
      down = on
      setPressing(on)
    }
    function pause() {
      if (state !== 'running') return
      gas(false)
      change('paused')
    }
    function hide() {
      if (document.hidden) pause()
    }
    function key(e: KeyboardEvent) {
      if (e.code === 'KeyP' && e.type === 'keydown' && !e.repeat) pause()
      if ((e.code !== 'Space' && e.code !== 'ArrowUp') || !['running', 'ready', 'paused'].includes(state)) return
      e.preventDefault()
      if (!e.repeat) gas(e.type === 'keydown')
    }
    function fail(err: unknown, settling = false) {
      if (!live) return
      setRetryable(settling && (!(err instanceof ApiError) || err.status >= 500))
      setError(err instanceof ApiError ? err.message : '网络中断，请重试')
      change('error')
    }
    async function start() {
      try {
        const t = userId
          ? await api<Ticket>(endpoint, { body: { action: 'start', userId } })
          : { ...callbacks.current.demo, seed: crypto.getRandomValues(new Uint32Array(1))[0], id: 'demo' }
        if (!live) return
        ticket = t
        run = newRun(t.seed)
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
      const trace: Trace = { id: ticket.id, ticks: run.tick, edges }
      try {
        let r: Receipt
        if (userId) {
          r = await api<Receipt>(endpoint, { body: { action: 'finish', userId, trace } })
        } else {
          r = {
            meters: run.meters,
            claimed: ticket.claimed,
            chance: runOdds(run.meters),
            best: Math.max(ticket.best, run.meters),
          }
        }
        if (!live) return
        receipt = r
        callbacks.current.onResult(r)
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
          charge = run.charge
        while (remainder >= 1 && !run.ended) {
          if (held !== down) {
            held = down
            edges.push(run.tick)
          }
          advance(run, held)
          remainder--
        }
        if (before !== run.meters || charge !== run.charge) setHud({ meters: run.meters, charge: run.charge })
        if (charge !== run.charge) {
          if (!run.charge) tone(440, 220)
          else if (run.charge === CHARGE) tone(659, 784, 988)
          else tone(784, 988)
        }
        if (before < GOAL && run.meters >= GOAL) tone(523, 784, 1047)
        if (run.ended) {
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
  }, [userId, outfit, round])

  function fly(e: PointerEvent<HTMLElement>) {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    control.current.gas(true)
  }
  function release(e: PointerEvent<HTMLElement>) {
    if (e.isPrimary) control.current.gas(false)
  }
  const input = { onPointerDown: fly, onPointerUp: release, onPointerCancel: release, onLostPointerCapture: release }
  const ready = phase === 'ready'
  const playing = phase === 'running'
  const paused = phase === 'paused'
  const finished = phase === 'finished'
  const claimed = result?.claimed ?? stats.claimed
  const target = hud.meters >= GOAL
  const full = hud.charge === CHARGE
  const rolling = phase === 'claiming'
  const canDraw = finished && result && result.chance > 0 && !claimed
  const won = !!result?.award
  const chance = percent(result?.chance ?? runOdds(hud.meters))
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
    setError('')
    setResult(undefined)
    setRetryable(false)
    setPhase('loading')
    setRound((n) => n + 1)
  }
  return (
    <dialog
      ref={dialog}
      className="jr"
      aria-label="小喷友快跑"
      data-phase={phase}
      onCancel={(e) => {
        e.preventDefault()
        if (playing) control.current.pause()
        else if (!rolling) close()
      }}
    >
      <header>
        <strong>
          <PixelIcon name="game" />
          小喷友快跑
        </strong>
        {!userId && <small>试玩</small>}
        <span />
        <button
          type="button"
          aria-label={sound ? '关闭音效' : '开启音效'}
          aria-pressed={sound}
          onClick={() => {
            if (!audio.current && typeof AudioContext !== 'undefined') audio.current = new AudioContext()
            if (!audio.current) return
            if (sound) void audio.current.suspend()
            else void audio.current.resume().then(() => tone(523, 784))
            setSound(!sound)
          }}
        >
          <PixelIcon name={sound ? 'speaker' : 'muted'} />
        </button>
        {playing && (
          <button type="button" aria-label="暂停" onClick={() => control.current.pause()}>
            <PixelIcon name="pause" />
          </button>
        )}
        <button type="button" aria-label="退出跑酷" disabled={rolling} onClick={close}>
          <PixelIcon name="close" />
        </button>
      </header>
      <div className="jr-hud">
        <div>
          <b>{hud.meters}</b> 米
        </div>
        <div className="jr-charge" aria-label={'护盾能量 ' + hud.charge + ' / ' + CHARGE}>
          {Array.from({ length: CHARGE }, (_, i) => (
            <i key={i} className={i < hud.charge ? 'lit' : ''} />
          ))}
          {full ? '护盾就绪' : '护盾'}
        </div>
        <div>最佳 {Math.max(result?.best ?? stats.best, hud.meters)} 米</div>
      </div>
      <div className="jr-screen" {...input} onContextMenu={(e) => e.preventDefault()}>
        <canvas ref={canvas} aria-label="按住上升，松开下降，穿过红色闸门，收集蓝色晶体" />
        {ready && (
          <div className="jr-intro">
            <b>小喷友快跑</b>
            <span>JET PAL　★　SKY RUN</span>
          </div>
        )}
        {(paused || finished || error || rolling || phase === 'settling') && (
          <div className={'jr-card' + (won ? ' won' : '')} role="status">
            <strong>
              {paused ? '已暂停' : error ? '无法完成操作' : rolling ? '抽取中…' : !result ? '结算中…' : prizeTitle}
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
                    {hud.meters} 米
                  </>
                )}
              </b>
            )}
            <span>
              {error ||
                (paused
                  ? '按住继续飞行'
                  : rolling
                    ? '本局中奖概率 ' + chance
                    : !result
                      ? '正在核对里程'
                      : won
                        ? userId
                          ? '已存入火花余额'
                          : '已存入试玩余额'
                        : claimed
                          ? '今日抽取机会已用完'
                          : target
                            ? '本局中奖概率 ' + chance
                            : '再飞 ' + (GOAL - hud.meters) + ' 米就能参与抽奖')}
            </span>
            {result?.dailyFlight && !rolling && (
              <small>
                今日首次飞满 {GOAL} 米 · 已得 {result.dailyFlight} 火花
              </small>
            )}
            {result && !canDraw && !rolling && !error && <small>本局中奖概率 {chance}</small>}
            {canDraw && <small>中奖后各档概率</small>}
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
        {playing && hud.meters >= GOAL && hud.meters < GOAL + 15 && !claimed && (
          <div className="jr-target">已达标 · 飞得越远概率越高</div>
        )}
      </div>
      <footer>
        <div className={'jr-reward' + (target ? ' met' : '')}>
          <PixelIcon name="star" />
          <span>
            {!userId ? '试玩 · ' : ''}
            {claimed
              ? '今日已抽取 · 明天 0 点重置'
              : canDraw
                ? '每日仅抽一次，未抽中也消耗机会'
                : target
                  ? '当前中奖概率 ' + chance + ' · 最高 5 火花'
                  : GOAL + ' 米起抽 · 概率 ' + percent(runOdds(GOAL)) + ' 起 · 最高 5 火花'}
          </span>
          {!claimed && <i style={{ width: Math.min(100, (hud.meters / GOAL) * 100) + '%' }} />}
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
        ) : (
          <button
            type="button"
            className="sb-main jr-gas"
            aria-pressed={pressing}
            disabled={!ready && !playing && !paused}
            {...input}
            onClick={(e) => {
              if (!e.detail) control.current.gas(!pressing)
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <PixelIcon name="up" />
            {ready
              ? '按住起飞'
              : paused
                ? '按住继续'
                : playing
                  ? pressing
                    ? '松开下降'
                    : '按住上升'
                  : phase === 'loading'
                    ? '准备中…'
                    : '结算中…'}
          </button>
        )}
        {canDraw ? (
          <button type="button" className="jr-back" onClick={restart}>
            放弃本局再跑 · 保留机会
          </button>
        ) : finished || paused || error ? (
          <button type="button" className="jr-back" onClick={close}>
            返回小喷友
          </button>
        ) : (
          <p>
            <span className="jr-desktop">按住空格或画面上升，松开下降 · </span>
            <span className="jr-phone">按住上升，松开下降 · </span>集齐 3 枚晶体抵挡一次撞击
          </p>
        )}
      </footer>
    </dialog>
  )
}
