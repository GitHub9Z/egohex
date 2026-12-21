'use client'

import { useEffect, useRef } from 'react'
import type { BeastLook } from '@/lib/starBeast'
import { BeastArt } from './BeastArt'
import { flightDeck, flightPoint, type Maneuver, type Point } from './flightPath'
import { jetPaths } from './jets'
import './Flight.css'

type Props = { look: BeastLook; stage?: boolean; reaction?: number; size?: number; label?: string; still?: boolean }
type Box = { x: number; y: number; w: number; h: number; control: boolean }

// Use actual text line boxes, rather than treating an entire blog column as
// occupied. Recalculate on resize and reflow, never inside the flight loop.
function obstacles(root: HTMLElement, area: DOMRect) {
  const result: Box[] = []
  function add(rect: DOMRect, control: boolean) {
    if (!rect.width || !rect.height) return
    result.push({ x: rect.left - area.left, y: rect.top - area.top, w: rect.width, h: rect.height, control })
  }
  const doc = root.ownerDocument
  for (const el of root.querySelectorAll(
    'a:not(.post-card__who), button:not(.post-pet), input, textarea, video, iframe, img, .post-card__action',
  )) {
    add(el.getBoundingClientRect(), true)
  }
  const walker = doc.createTreeWalker(root, 4)
  const range = doc.createRange()
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (!node.textContent?.trim() || node.parentElement?.closest('.sb-airspace, script, style')) continue
    range.selectNodeContents(node)
    for (const rect of range.getClientRects()) add(rect, false)
    if (result.length > 350) break
  }
  return result
}
const clamp = (v: number) => Math.max(0, Math.min(1, v))
export function Flight({ look, stage = false, reaction = 0, size = 42, label, still = false }: Props) {
  const field = useRef<HTMLSpanElement>(null)
  const trigger = useRef<() => void>(() => {})
  useEffect(() => {
    const area = field.current!
    const root = area.parentElement!
    const actor = area.querySelector<HTMLElement>('.sb-pilot')!
    const plumes = actor.querySelectorAll<SVGPathElement>('.sb-plume path')
    const shadow = area.querySelector<HTMLElement>('.sb-shadow')
    const view = area.ownerDocument.defaultView!
    const reduced = view.matchMedia('(prefers-reduced-motion: reduce)')
    const nextMotion = flightDeck()
    let width = 0,
      height = 0,
      side = 0,
      x0 = 0,
      y0 = 0,
      dx = 0,
      dy = 0
    let boxes: Box[] = []
    let pads: Point[] = []
    let from: Point = stage ? { x: 0.5, y: 0.52 } : { x: 0.91, y: 0.98 }
    let to = from,
      position = from
    let current: Maneuver = 'cruise',
      progress = 1,
      duration = 1
    let wait = stage ? 1.45 : Math.random() * 0.75 + 0.18
    let facing = 1,
      time = 0,
      bank = 0,
      boost = 0,
      power = 0.24,
      wind = 0
    let last = 0,
      raf = 0,
      visible = false,
      burn = -1,
      action = 0
    function blocked(x: number, y: number) {
      const r = side * 0.5
      for (const b of boxes)
        if (x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h) return b.control ? 2 : 1
      return 0
    }
    function measure() {
      const rect = area.getBoundingClientRect()
      width = rect.width
      height = rect.height
      if (!width || !height || !visible) return
      side = Math.round(stage ? Math.min(height * 0.66, width * 0.46) : Math.min(size, width * 0.23, height * 0.3))
      actor.style.width = side + 'px'
      actor.style.height = side + 'px'
      x0 = side * (stage ? 0.64 : 0.56) + 3
      y0 = stage ? Math.max(31, side * 0.55) : side * 0.54 + 3
      dx = Math.max(0, width - 2 * x0)
      dy = Math.max(0, height - y0 - side * 0.62 - 3)
      if (stage) return
      boxes = obstacles(root, rect)
      pads = []
      for (const x of [0.01, 0.12, 0.29, 0.52, 0.72, 0.89, 0.99])
        for (const y of [0.02, 0.19, 0.35, 0.55, 0.76, 0.98]) {
          if (!blocked(x0 + dx * x, y0 + dy * y)) pads.push({ x, y })
        }
      if (!time && pads.length) {
        from = pads[pads.length - 1]
        to = position = from
      }
    }
    function depart() {
      from = position
      current = nextMotion()
      progress = 0
      const left = from.x > 0.5
      if (stage) {
        to = { x: left ? 0.03 + Math.random() * 0.2 : 0.77 + Math.random() * 0.2, y: 0.12 + Math.random() * 0.74 }
      } else {
        // Aim at a clear berth on the other side. A high pass is still
        // possible in a completely full card, but never park over text.
        const candidates = pads.filter((p) => Math.abs(p.x - from.x) > 0.44 || Math.abs(p.y - from.y) > 0.53)
        const choice = candidates.length ? candidates : pads
        to = choice[Math.floor(Math.random() * choice.length)] ?? { x: left ? 0.02 : 0.98, y: 0.97 }
        if (from.y > 0.59 && to.y > 0.59 && current === 'cruise') {
          const high = choice.filter((p) => p.y < 0.5)
          if (high.length) to = high[Math.floor(Math.random() * high.length)]
        }
      }
      const travel = Math.hypot((to.x - from.x) * dx, (to.y - from.y) * dy)
      const speed = stage ? 145 : 200
      duration = Math.min(5.8, Math.max(1.6, 1 + travel / speed)) * (current === 'boost' ? 0.7 : 1)
      if (current === 'loop' || current === 'figure8') duration = Math.max(3.3, duration)
      actor.dataset.motion = current
    }
    function paint(dt: number, freeze = false) {
      if (!side) return
      const prev = position
      time += dt
      if (!freeze) {
        if (progress >= 1) {
          wait -= dt
          if (wait <= 0) depart()
        }
        progress = clamp(progress + (dt * (1 + boost * 0.72)) / duration)
      }
      const pose = flightPoint(from, to, current, progress)
      position = pose
      const vx = dt ? ((pose.x - prev.x) * dx) / dt : 0,
        vy = dt ? ((pose.y - prev.y) * dy) / dt : 0
      if (progress >= 1 && wait <= 0) {
        wait = blocked(x0 + dx * pose.x, y0 + dy * pose.y) ? 0.08 : 0.7 + Math.random() * 1.2
        actor.dataset.motion = 'hover'
      }
      const speed = clamp(Math.hypot(vx, vy) / Math.max(130, side * 1.8))
      const dir = Math.abs(vx) > 36 ? -Math.sign(vx) : Math.sign(facing || 1)
      const lerp = 1 - Math.exp(-dt * 9)
      facing += (dir - facing) * (1 - Math.exp(-dt * 13))
      bank += (Math.max(-23, Math.min(23, vx * 0.064 + dir * vy * 0.042)) - bank) * lerp
      power += (clamp(0.24 + speed * 0.62 + boost + (vy < 0 ? 0.13 : 0)) - power) * lerp
      wind += (0.6 * speed - wind) * lerp
      const roll = action % 2 === 1 ? 360 * (1 - boost) ** 2 * (1 + 2 * boost) : 0
      const bob = freeze ? 0 : Math.sin(time * 2.9) * Math.min(4, side * 0.065)
      const x = x0 + dx * pose.x
      const y = y0 + dy * pose.y + bob - Math.sin(Math.PI * boost) * side * 0.1
      const over = stage ? 0 : blocked(x, y)
      const angle = freeze ? 0 : bank + pose.spin + Math.sin(time * 2.4) * 3 + roll
      const turn = Math.sign(facing || 1) * (0.24 + Math.abs(facing) * 0.76)
      actor.style.transform = `translate3d(${x - side / 2}px,${y - side / 2}px,0) rotate(${angle}deg) scaleX(${turn})`
      if (!stage) {
        actor.style.pointerEvents = over ? 'none' : 'auto'
        actor.style.opacity = over === 2 ? '.17' : over ? '.38' : '1'
      }
      if (shadow)
        shadow.style.transform =
          'translateX(' + x + 'px) translateX(-50%) scaleX(' + (1 - ((height - y) / height) * 0.67) + ')'
      const tick = Math.floor(time * 14)
      if (burn !== tick) {
        burn = tick
        const paths = jetPaths(look.back, tick, power, wind, stage ? 1.55 : 1.2)
        plumes.forEach((path, i) => path.setAttribute('d', paths[i]))
      }
      boost = Math.max(0, boost - dt / 1.1)
    }
    function tick(now: number) {
      const dt = last ? Math.max(0, Math.min(0.065, (now - last) / 1000)) : 0
      last = now
      paint(dt)
      raf = view.requestAnimationFrame(tick)
    }
    function sync() {
      view.cancelAnimationFrame(raf)
      last = 0
      if (!visible || area.ownerDocument.hidden) return
      if (still || reduced.matches) paint(0, true)
      else tick(view.performance.now())
    }
    trigger.current = () => {
      if (!boost && !reduced.matches && !still) {
        action++
        boost = 1
        wait = 0
      }
    }
    const resize = new ResizeObserver(() => {
      measure()
      sync()
    })
    resize.observe(root)
    if (!stage) for (const child of root.children) if (child !== area) resize.observe(child)
    const io = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting
      if (visible) measure()
      area.classList.toggle('is-flying', visible)
      sync()
    })
    io.observe(area)
    reduced.addEventListener('change', sync)
    area.ownerDocument.addEventListener('visibilitychange', sync)
    return () => {
      trigger.current = () => {}
      resize.disconnect()
      io.disconnect()
      reduced.removeEventListener('change', sync)
      area.ownerDocument.removeEventListener('visibilitychange', sync)
      view.cancelAnimationFrame(raf)
    }
  }, [look.back, stage, size, still])
  useEffect(() => {
    if (reaction) trigger.current()
  }, [reaction])
  const sprite = <BeastArt look={look} animate={!still} />
  return (
    <span className={'sb-airspace' + (stage ? ' sb-testflight' : '')} ref={field}>
      {stage ? (
        <>
          <span className="sb-shadow" />
          <span className="sb-pilot">{sprite}</span>
        </>
      ) : (
        <button
          className="post-pet sb-pilot sb-post-sprite"
          type="button"
          title={label}
          aria-label={label}
          onClick={(e) => {
            e.stopPropagation()
            trigger.current()
          }}
        >
          {sprite}
        </button>
      )}
    </span>
  )
}
