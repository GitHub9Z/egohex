'use client'

import { useEffect, useRef } from 'react'
import type { BeastLook } from '@/lib/starBeast'
import { BeastArt } from './BeastArt'
import { flightDeck, flightPoint, type Maneuver, type Point } from './flightPath'
import { jetPaths } from './jets'
import './Flight.css'

type Props = { look: BeastLook; reaction?: number }
const clamp = (v: number) => Math.max(0, Math.min(1, v))
export function Flight({ look, reaction = 0 }: Props) {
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
    let from: Point = { x: 0.5, y: 0.52 }
    let to = from,
      position = from
    let current: Maneuver = 'cruise',
      progress = 1,
      duration = 1
    let wait = 1.45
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
    function measure() {
      const rect = area.getBoundingClientRect()
      width = rect.width
      height = rect.height
      if (!width || !height || !visible) return
      side = Math.round(Math.min(height * 0.66, width * 0.46))
      actor.style.width = side + 'px'
      actor.style.height = side + 'px'
      x0 = side * 0.64 + 3
      y0 = Math.max(31, side * 0.55)
      dx = Math.max(0, width - 2 * x0)
      dy = Math.max(0, height - y0 - side * 0.62 - 3)
    }
    function depart() {
      from = position
      current = nextMotion()
      progress = 0
      const left = from.x > 0.5
      to = { x: left ? 0.03 + Math.random() * 0.2 : 0.77 + Math.random() * 0.2, y: 0.12 + Math.random() * 0.74 }
      const travel = Math.hypot((to.x - from.x) * dx, (to.y - from.y) * dy)
      const speed = 145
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
        wait = 0.7 + Math.random() * 1.2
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
      const angle = freeze ? 0 : bank + pose.spin + Math.sin(time * 2.4) * 3 + roll
      const turn = Math.sign(facing || 1) * (0.24 + Math.abs(facing) * 0.76)
      actor.style.transform = `translate3d(${x - side / 2}px,${y - side / 2}px,0) rotate(${angle}deg) scaleX(${turn})`
      if (shadow)
        shadow.style.transform =
          'translateX(' + x + 'px) translateX(-50%) scaleX(' + (1 - ((height - y) / height) * 0.67) + ')'
      const tick = Math.floor(time * 24)
      if (burn !== tick) {
        burn = tick
        const paths = jetPaths(look.back, tick * 2.5, power, wind, 1)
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
      if (reduced.matches) paint(0, true)
      else tick(view.performance.now())
    }
    trigger.current = () => {
      if (!boost && !reduced.matches) {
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
  }, [look.back])
  useEffect(() => {
    if (reaction) trigger.current()
  }, [reaction])
  return (
    <span className="sb-airspace sb-testflight" ref={field}>
      <span className="sb-shadow" />
      <span className="sb-pilot">
        <BeastArt look={look} animate />
      </span>
    </span>
  )
}
