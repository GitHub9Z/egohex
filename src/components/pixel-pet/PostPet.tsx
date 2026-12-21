'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import type { PublicPet } from '@/lib/pixelPet'
import { STARTER } from '@/lib/starBeast'
import { rideById, RIDES } from '@/lib/jetMounts'
import { FLOOR, HZ, newRun, speed, steer } from '@/lib/jetRun'
import { pilotArt } from '../star-beast/pilotArt'
import './PostPet.css'

// Find a horizontal lane in the existing whitespace, usually to the right of
// the actions. Layout is read on reflow only. Never cover text or controls.
function runway(area: HTMLElement) {
  const root = area.parentElement!
  const rect = area.getBoundingClientRect()
  const boxes: DOMRect[] = []
  for (const el of root.querySelectorAll(
    'button, a:not(.post-card__who, .post-pet), img, video, iframe, .post-card__action, input, textarea, pre, .img-grid',
  )) {
    for (const b of el.getClientRects()) boxes.push(b)
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (!node.textContent?.trim() || node.parentElement?.closest('script, style, .post-pet')) continue
    range.selectNodeContents(node)
    for (const b of range.getClientRects()) boxes.push(b)
  }
  // The footer is usually clear. When actions fill a phone's entire bottom
  // row, the end of the final text line can still fit a small runway.
  const footer = root.querySelector('.post-card__actions')?.getBoundingClientRect()
  const bases = [rect.bottom - 3]
  if (footer) bases.push(footer.top - 1)
  const header = root.querySelector('.post-card__head')?.getBoundingClientRect()
  if (header) bases.push(header.bottom, header.top + 20)
  let best = { left: 0, bottom: 0, width: 0, height: 0, score: 0 }
  const sorted = boxes.sort((a, b) => a.left - b.left)
  for (const bottom of bases) {
    if (best.width >= 105 && best.height >= 40) break
    for (const height of [106, 86, 70, 57, 49, 42, 36, 30, 26, 22]) {
      if (bottom - height < rect.top) continue
      let left = rect.left + 3
      for (const b of [
        ...sorted,
        { left: rect.right, right: rect.right, top: rect.top, bottom: rect.bottom, width: 1 },
      ]) {
        if (!b.width || b.bottom <= bottom - height - 1 || b.top >= bottom) continue
        const width = Math.min(rect.right, b.left) - 3 - left
        const score = Math.min(width, 380) * Math.min(height, 70) * (bottom === bases[0] ? 1.5 : 1)
        if (width >= 56 && score > best.score)
          best = { left: left - rect.left, bottom: rect.bottom - bottom, width, height, score }
        left = Math.max(left, b.right + 3)
      }
    }
  }
  return best
}

export function PostPet({ pet, href, onOpen }: { pet: PublicPet; href: string; onOpen: () => void }) {
  const field = useRef<HTMLSpanElement>(null)
  const look = pet.beast ?? STARTER
  const ride = rideById(pet.ride) ?? RIDES[0]
  useEffect(() => {
    const area = field.current!
    const root = area.parentElement!
    const lane = area.firstElementChild as HTMLElement
    const actor = lane.firstElementChild as HTMLElement
    const canvas = actor.firstElementChild as HTMLCanvasElement
    const ctx = canvas.getContext('2d')!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const s = newRun(0, ride.model)
    const { pilot } = pilotArt(ctx, look)
    s.y = FLOOR
    let width = 0,
      height = 0,
      scale = 1,
      x = 0,
      dir = 1,
      changedAt = 0,
      elapsed = 0
    let visible = false,
      frame = 0,
      last = 0,
      remainder = 0
    function measure() {
      if (!visible) return
      const r = runway(area)
      scale = Math.min(1, r.height / 63, r.width / 146)
      lane.hidden = !scale
      if (!scale) return
      lane.style.width = r.width + 'px'
      lane.style.height = r.height + 'px'
      lane.style.left = r.left + 'px'
      lane.style.bottom = r.bottom + 'px'
      const nextWidth = r.width / scale
      x = width ? Math.max(46, Math.min(nextWidth - 46, (x * nextWidth) / width)) : 48
      width = nextWidth
      height = r.height / scale
    }
    function step() {
      s.tick++
      const stride = speed(s.tick) / HZ
      s.scroll += stride
      x += dir * stride
      elapsed++
      if (x >= width - 46 || x <= 46) {
        dir = x >= width - 46 ? -1 : 1
        x = Math.max(46, Math.min(width - 46, x))
        elapsed = 0
        // A short lane may require several passes before changing vehicle.
        if (s.tick - changedAt >= HZ * 2) {
          s.mounted = !s.mounted
          changedAt = s.tick
          s.jumps = 0
          s.pressed = false
          if (s.mounted) s.boarded = s.tick
        }
      }
      const room = Math.max(0, height - (s.mounted ? 56 : 42))
      const duration = (width - 92) / stride
      const burn = Math.min(18, Math.floor(room / 3), Math.floor((duration - 21) / 4))
      const launch = Math.max(4, Math.floor((duration - burn * 3 - 18) / 2))
      const boost = burn > 0 && elapsed >= launch && elapsed < launch + burn
      // Ground vehicles follow the rail. Flying mounts hold a low cruising line.
      const pressed = !s.mounted
        ? boost
        : ride.model === 'drake'
          ? s.y + s.vy * 0.13 < FLOOR - room * 0.44
          : ride.model === 'ray' && room > 24 && s.y > FLOOR - 4 && s.vy >= 0
      steer(s, pressed)
      if (s.y < FLOOR - room) {
        s.y = FLOOR - room
        s.vy = Math.max(0, s.vy)
      }
    }
    function paint() {
      if (!scale) return
      const w = Math.max(36, (s.mounted ? 88 : 46) * scale)
      const h = Math.max(36, (s.mounted ? 60 : 42) * scale)
      const y = (height - 20 + s.y - FLOOR) * scale
      actor.style.width = w + 'px'
      actor.style.height = h + 'px'
      actor.style.transform = 'translate3d(' + (x * scale - w / 2) + 'px,' + (y - h + 20 * scale) + 'px,0)'
      canvas.style.transform = 'translate(-50%,0) scale(' + dir * scale + ',' + scale + ')'
      canvas.style.bottom = 20 * scale + 'px'
      ctx.setTransform(2, 0, 0, 2, 0, 0)
      ctx.clearRect(0, 0, 216, 128)
      pilot(s, ride, 108, 64, s.tick, s.scroll, s.pressed)
    }
    function loop(now: number) {
      remainder += last ? (Math.min(100, now - last) * HZ) / 1000 : 0
      last = now
      while (remainder >= 1) {
        step()
        remainder--
      }
      paint()
      frame = requestAnimationFrame(loop)
    }
    function sync() {
      cancelAnimationFrame(frame)
      last = 0
      if (!visible || document.hidden) return
      measure()
      if (!scale) return
      if (reduced.matches || actor.matches(':focus-visible')) paint()
      else frame = requestAnimationFrame(loop)
    }
    const resize = new ResizeObserver(sync)
    resize.observe(root)
    for (const child of root.children) if (child !== area) resize.observe(child)
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    io.observe(area)
    actor.addEventListener('focus', sync)
    actor.addEventListener('blur', sync)
    reduced.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      io.disconnect()
      actor.removeEventListener('focus', sync)
      actor.removeEventListener('blur', sync)
      reduced.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [look, ride])
  return (
    <span className="post-runway" ref={field}>
      <span hidden>
        <Link
          className="post-pet"
          href={href}
          prefetch={false}
          aria-label="进入小喷友跑酷"
          onClick={(e) => {
            e.stopPropagation()
            onOpen()
          }}
        >
          <canvas width="432" height="256" aria-hidden />
        </Link>
      </span>
    </span>
  )
}
