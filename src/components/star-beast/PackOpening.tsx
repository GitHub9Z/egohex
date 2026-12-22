'use client'

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { rideById, type RideId } from '@/lib/jetMounts'
import { PixelIcon } from './PixelIcon'
import { goldBurst } from './goldBurst'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { BeastArt } from './BeastArt'
import { Rank } from './Rank'
import { setLook, type JetSet } from '@/lib/jetSets'
import { canvasView, packPrints, type Motion, type PackView } from './packArt'
import './PackOpening.css'

type Step = 'seal' | 'pull' | 'result'
type Drag = { id: number; x: number; y: number; offset: number; step: Step }
const limit = (n: number) => Math.min(1, Math.max(0, n))
// Lettering uses the same stepped grid at every device pixel ratio.
function GoldTitle() {
  const s = 'M1 0h6v2H2v2h4v1h1v4H6v1H0V8h5V6H1V5H0V1h1z'
  return (
    <div className="sb-gold-title">
      <i />
      <svg viewBox="0 0 25 10" role="img" aria-label="SSR" shapeRendering="crispEdges">
        <defs>
          <linearGradient id="sb-metal" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#fff" offset=".2" />
            <stop stopColor="#fff5a1" offset=".2" />
            <stop stopColor="#fff5a1" offset=".5" />
            <stop stopColor="#ffc217" offset=".5" />
            <stop stopColor="#ffe047" offset=".8" />
            <stop stopColor="#ff9e18" offset=".8" />
          </linearGradient>
        </defs>
        <g fill="url(#sb-metal)">
          <path d={s} />
          <path transform="translate(9)" d={s} />
          <path fillRule="evenodd" d="M18 0h6v1h1v4h-1v1h-1v1h1v1h1v2h-3V8h-1V7h-1v3h-2zM20 2h3v2h-3z" />
        </g>
      </svg>
      <i />
    </div>
  )
}
const ease = (n: number) => 1 - (1 - n) ** 3

export function PackOpening({
  card,
  cards,
  bonus,
  busy,
  error,
  equip,
  again,
  price,
  available,
  close,
  demo = false,
}: {
  card: JetSet
  cards: JetSet[]
  bonus?: RideId[]
  busy: boolean
  error: string
  again: () => void
  price: number
  available: number
  equip: (choice: JetSet) => void
  close: () => void
  demo?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const mount = useRef<HTMLDivElement>(null)
  const sky = useRef<HTMLCanvasElement>(null)
  const multi = cards.length === 10
  const [spread, setSpread] = useState(false)
  const [pick, setPick] = useState(0)
  const gift = bonus?.length ? (
    <small className="sb-gift">额外掉落 · 坐骑皮肤 {bonus.map((id) => rideById(id)?.name).join('、')}</small>
  ) : null
  const gold = card.tier === 'SSR'
  const step = useRef<Step>('seal')
  const [phase, setPhase] = useState<Step>('seal')
  const [quick, setQuick] = useState(false)
  const drag = useRef<Drag | null>(null)
  const frame = useRef<Motion>({ tear: 0, open: 0, lift: 0, flip: 0, direction: 1, x: 0, y: 0, clock: 0 })
  const aim = useRef({ x: 0, y: 0 })
  const skip = useRef(false)
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  useEffect(() => {
    if (!multi || phase !== 'result') return
    const instant = quick || matchMedia('(prefers-reduced-motion: reduce)').matches
    const id = window.setTimeout(() => setSpread(true), instant ? 0 : gold ? 2050 : 1400)
    return () => window.clearTimeout(id)
  }, [multi, phase, quick, gold])
  useEffect(() => {
    if (spread) return
    const node = mount.current!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const art = packPrints(card)
    const burst = sky.current ? goldBurst(sky.current, node) : undefined
    const fallback = document.createElement('canvas')
    let view: PackView = canvasView(fallback, art)
    node.replaceChildren(fallback)
    node.dataset.engine = 'canvas'
    let active = true
    const canvas = document.createElement('canvas')
    function recover(event: Event) {
      event.preventDefault()
      if (!active) return
      const old = view
      canvas.removeEventListener('webglcontextlost', recover)
      view = canvasView(fallback, art)
      node.replaceChildren(fallback)
      node.dataset.engine = 'canvas'
      old.dispose()
      view.render(frame.current)
    }
    // Render the printed pack immediately while loading Three.js on demand.
    if (!reduced.matches && window.WebGL2RenderingContext) {
      void import('./foil3d')
        .then(({ createFoilView }) => {
          if (!active || skip.current || reduced.matches) return
          const next = createFoilView(canvas, art)
          view.dispose()
          view = next
          canvas.addEventListener('webglcontextlost', recover)
          node.replaceChildren(canvas)
          node.dataset.engine = 'webgl'
        })
        .catch(() => {
          /* The interactive canvas version is already running. */
        })
    }
    let lastStill = ''
    let raf = 0,
      last = performance.now(),
      open = 0,
      flip = 0,
      reveal = 0,
      stillBurst = false
    const f = frame.current
    function tick(now: number) {
      const dt = Math.min(0.08, Math.max(0, (now - last) / 1000))
      last = now
      const immediate = skip.current || reduced.matches
      if (!immediate) stillBurst = false
      if (!immediate) f.clock += dt
      if (step.current !== 'seal') {
        open = immediate ? 1 : limit(open + dt * 2.6)
        f.tear = Math.min(1, f.tear + (immediate ? 1 : dt * 4))
        f.open = ease(open)
      }
      if (step.current === 'result') {
        f.lift = immediate ? 1 : limit(f.lift + dt * 2.6)
        if (f.lift >= 0.92) {
          reveal = immediate ? 3.87 : reveal + dt
          flip = immediate ? 1 : limit((reveal - (burst ? 0.28 : 0)) * 1.72)
          if (burst && !stillBurst) {
            burst.draw(reveal - (0.28 + 0.5 / 1.72))
            stillBurst = immediate
          }
        }
        f.flip = flip * flip * (3 - 2 * flip)
      }
      const lerp = immediate ? 0 : 1 - Math.exp(-dt * 9)
      f.x += (aim.current.x - f.x) * lerp
      f.y += (aim.current.y - f.y) * lerp
      if (!document.hidden && (!immediate || lastStill !== [f.tear, f.open, f.lift, f.flip].join())) {
        view.render(f)
        if (immediate) lastStill = [f.tear, f.open, f.lift, f.flip].join()
      }
      raf = requestAnimationFrame(tick)
    }
    tick(last)
    return () => {
      burst?.dispose()
      active = false
      cancelAnimationFrame(raf)
      canvas.removeEventListener('webglcontextlost', recover)
      view.dispose()
      node.replaceChildren()
    }
  }, [card, spread])

  function advance(next: Step, fast = false) {
    if (fast) {
      skip.current = true
      setQuick(true)
    }
    step.current = next
    setPhase(next)
    drag.current = null
    aim.current = { x: 0, y: 0 }
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const offset = step.current === 'seal' ? frame.current.tear : frame.current.lift
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, step: step.current, offset }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) return
    const d = drag.current
    const box = e.currentTarget.getBoundingClientRect()
    if (d || e.pointerType === 'mouse') {
      const strength = d?.step === 'result' ? 1.8 : 1
      aim.current = {
        x: ((e.clientX - box.left) / box.width - 0.5) * strength,
        y: ((e.clientY - box.top) / box.height - 0.5) * strength,
      }
    }
    if (!d || d.id !== e.pointerId) return
    const f = frame.current
    const dx = e.clientX - d.x
    if (d.step === 'seal') {
      if (!d.offset && Math.abs(dx) > 1) f.direction = Math.sign(dx)
      // A gesture starting near the centre should finish by the packet edge.
      // A second swipe continues a partial tear even after a change of grip.
      const startX = (d.x - box.left) / box.width
      const span = dx > 0 ? 0.79 - startX : startX - 0.21
      const travel = box.width * Math.max(0.24, Math.min(0.54, span))
      f.tear = Math.max(f.tear, limit(d.offset + Math.abs(dx) / travel))
      if (f.tear >= 0.91) advance('pull')
    } else if (d.step === 'pull') {
      f.lift = limit(d.offset + (d.y - e.clientY) / (box.height * 0.36))
      if (f.lift >= 0.86) advance('result')
    }
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== drag.current?.id) return
    drag.current = null
    aim.current = { x: 0, y: 0 }
  }
  const result = phase === 'result'
  const repeat = !demo && (
    <button type="button" className="sb-draw-again" disabled={busy || available < price} onClick={again}>
      再来一抽
      <small>{available < price ? '火花不足' : price + ' 火花'}</small>
    </button>
  )
  return (
    <dialog
      className={'sb-reveal sb-' + card.tier + (quick ? ' sb-quick' : '')}
      ref={dialog}
      data-step={phase}
      aria-label="打开小喷友卡包"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      {spread ? (
        <div className="sb-batch">
          <header>
            <small>JET PAL　/　10</small>
            <strong>十连收获</strong>
          </header>
          <div className="sb-batch-cards" role="group" aria-label="选择一套藏品装备">
            {cards.map((item, i) => (
              <button
                key={item.id}
                disabled={busy}
                aria-pressed={pick === i}
                style={{ animationDelay: i * 60 + 'ms' }}
                aria-label={item.tier + ' #' + item.id}
                type="button"
                className={'sb-card sb-' + item.tier}
                onClick={() => setPick(i)}
              >
                <span>
                  <Rank tier={item.tier} />
                  {pick === i && <PixelIcon name="check" />}
                </span>
                <div>
                  <BeastArt look={setLook(item)} />
                </div>
                <strong>#{item.id}</strong>
              </button>
            ))}
          </div>
          <div className="sb-reveal-actions">
            <div role="status">
              <Rank tier={cards[pick].tier} /> #{cards[pick].id}
              {gift}
            </div>
            {error && <p role="alert">{error}</p>}
            <button type="button" disabled={busy} onClick={close}>
              收进藏品
            </button>
            <button type="button" disabled={busy} onClick={() => equip(cards[pick])}>
              {busy ? '保存中…' : '装备选中套装'}
            </button>
            {repeat}
          </div>
        </div>
      ) : (
        <div className="sb-opening">
          {gold ? (
            <canvas className="sb-gold-sky" aria-hidden="true" ref={sky} />
          ) : (
            <div className="sb-burst" aria-hidden="true">
              {Array.from({ length: 36 }, (_, i) => (
                <i
                  key={i}
                  style={
                    {
                      '--angle': i * 137.5 + 'deg',
                      '--length': 15 + ((i * 39) % 35) + 'vmin',
                      '--wait': (i % 4) * 0.036 + 's',
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          )}
          <header aria-live="polite">
            {result && gold ? (
              <GoldTitle />
            ) : (
              <>
                <small>EGOHEX　/　JET PAL</small>
                <strong>{result ? '获得新套装' : multi ? '小喷友十连包' : '小喷友神秘包'}</strong>
              </>
            )}
          </header>
          {!result && (
            <button className="sb-skip" type="button" onClick={() => advance('result', true)}>
              跳过
            </button>
          )}
          <div
            className="sb-viewport"
            ref={mount}
            aria-hidden="true"
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={release}
            onLostPointerCapture={release}
            onPointerCancel={release}
            onPointerLeave={() => {
              if (!drag.current) aim.current = { x: 0, y: 0 }
            }}
          />
          {result ? (
            <div className="sb-reveal-actions">
              <div role="status">
                <Rank tier={card.tier} /> {demo ? '演示' : '#' + card.id}
                {!multi && gift}
              </div>
              {error && <p role="alert">{error}</p>}
              {multi ? (
                <button type="button" onClick={() => setSpread(true)}>
                  查看全部 10 套
                </button>
              ) : (
                <>
                  <button type="button" disabled={busy} onClick={close}>
                    {demo ? '结束演示' : '收进藏品'}
                  </button>
                  <button type="button" disabled={busy} onClick={() => equip(card)}>
                    {busy ? '保存中…' : demo ? '试穿套装' : '立即装备'}
                  </button>
                  {repeat}
                </>
              )}
            </div>
          ) : (
            <div className="sb-instruction" aria-live="polite">
              <strong>
                {phase === 'seal' ? (
                  <>
                    <PixelIcon name="swipe" /> 横滑撕开封条
                  </>
                ) : (
                  <>
                    <PixelIcon name="up" /> 向上抽出套装
                  </>
                )}
              </strong>
              <button type="button" onClick={() => advance(phase === 'seal' ? 'pull' : 'result')}>
                {phase === 'seal' ? '点击撕开' : '点击出卡'}
              </button>
            </div>
          )}
        </div>
      )}
    </dialog>
  )
}
