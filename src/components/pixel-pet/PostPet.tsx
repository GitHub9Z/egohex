'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import type { PublicPet } from '@/lib/pixelPet'
import { STARTER } from '@/lib/starBeast'
import { rideById, RIDES } from '@/lib/jetMounts'
import { DRAGONS, FLOOR, newRun } from '@/lib/jetRun'
import { pilotArt } from '../star-beast/pilotArt'
import './PostPet.css'

const actions = ['walk', 'sleep', 'boost', 'hop', 'ride', 'look', 'float', 'stretch'] as const
type Action = (typeof actions)[number]
const duration: Record<Action, number> = {
  walk: 2.5,
  sleep: 3.4,
  boost: 1.9,
  hop: 1.65,
  ride: 3.5,
  look: 1.6,
  float: 2.6,
  stretch: 1.8,
}

export function PostPet({ pet, href, onOpen }: { pet: PublicPet; href: string; onOpen: () => void }) {
  const field = useRef<HTMLCanvasElement>(null)
  const look = pet.beast ?? STARTER
  const skin = rideById(pet.ride)
  useEffect(() => {
    const canvas = field.current!
    const ctx = canvas.getContext('2d')!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let ride = skin ?? RIDES[0]
    const s = newRun(0)
    let lastSpecies: typeof s.model | undefined
    const { pilot } = pilotArt(ctx, look)
    let visible = false,
      frame = 0,
      last = 0,
      time = 0,
      age = 0
    let action: Action = 'look'
    let length = 0.4 + Math.random() * 0.8
    let direction = Math.random() < 0.5 ? 1 : -1
    let deck: Action[] = []
    let untilRide = Math.floor(Math.random() * 3)
    function choose() {
      if (untilRide-- <= 0) {
        action = 'ride'
        untilRide = 2 + Math.floor(Math.random() * 3)
        const species = DRAGONS.filter((m) => m !== lastSpecies)
        const model = species[Math.floor(Math.random() * species.length)]
        ride = skin?.model === model ? skin : RIDES.find((r) => r.model === model && !r.price)!
        lastSpecies = model
        s.model = model
      } else {
        if (!deck.length) deck = actions.filter((a) => a !== 'ride')
        const choices = deck.filter((a) => a !== action)
        action = choices[Math.floor(Math.random() * choices.length)] ?? deck[0]
        deck.splice(deck.indexOf(action), 1)
      }
      length = duration[action] * (0.8 + Math.random() * 0.5)
      age = 0
      if (Math.random() < 0.42) direction *= -1
    }
    function paint() {
      const u = age / length
      const arc = Math.sin(Math.PI * u) ** 2
      const rest = action === 'sleep' || action === 'stretch'
      const walk = action === 'walk'
      const mounted = action === 'ride'
      const jet = action === 'boost' || action === 'float'
      const lift =
        arc *
        (action === 'hop'
          ? 8 * Math.abs(Math.sin(u * Math.PI * 3))
          : mounted
            ? 3 + Math.sin(u * Math.PI * 4)
            : jet
              ? 7 + 1.5 * Math.sin(u * Math.PI * 4)
              : 0)
      const sway = walk
        ? 15 * Math.sin(u * Math.PI * 2)
        : mounted
          ? 5 * arc + 2 * Math.sin(u * 2 * Math.PI)
          : jet
            ? 11 * arc
            : 0
      const squeeze = rest ? (action === 'sleep' ? -0.27 : 0.13) * arc : 0
      s.mounted = mounted
      s.y = FLOOR - lift
      s.tick = Math.floor(time * 60)
      s.vy = jet || mounted || action === 'hop' ? -75 * Math.sin(u * Math.PI * 2) : 0
      s.boarded = mounted ? s.tick - Math.floor(Math.min(age, length - age) * 60) : -100
      s.tapped = jet || mounted ? s.tick - Math.floor(age * 60) : -100
      ctx.setTransform(2, 0, 0, 2, 0, 0)
      ctx.clearRect(0, 0, 68, 36)
      ctx.save()
      ctx.translate(34 + direction * sway, 32)
      const scale = mounted ? (ride.model === 'drake' ? 0.36 : 0.425) : 0.68
      ctx.scale(
        (walk && u > 0.25 && u < 0.75 ? -1 : 1) * direction * scale,
        scale * (1 + squeeze + 0.035 * Math.sin(time * 3)),
      )
      if (rest || action === 'look') ctx.rotate((rest ? 0.27 : 0.13) * Math.sin(u * Math.PI * 2) * arc)
      pilot(
        s,
        ride,
        0,
        -16 - lift / scale,
        walk || jet || mounted || action === 'hop' ? s.tick : 0,
        age * 95,
        (jet || mounted) && u > 0.09 && u < 0.8,
      )
      ctx.restore()
      if (action === 'sleep' && arc > 0.15) {
        ctx.font = 'bold 9px monospace'
        ctx.fillStyle = '#486b75'
        ctx.fillText('z', 48, 21 - ((age * 4) % 10))
        ctx.fillText('Z', 54, 14 - ((age * 4) % 10))
      }
    }
    function loop(now: number) {
      if (!last || now - last >= 15) {
        const dt = last ? Math.min(100, now - last) / 1000 : 0
        time += dt
        age += dt
        last = now
        if (age >= length) choose()
        paint()
      }
      frame = requestAnimationFrame(loop)
    }
    function sync() {
      cancelAnimationFrame(frame)
      last = 0
      if (!visible || document.hidden) return
      if (reduced.matches) {
        action = 'look'
        age = 0
        paint()
      } else frame = requestAnimationFrame(loop)
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(canvas)
    reduced.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      reduced.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [look, skin])
  return (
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
      <canvas ref={field} width="136" height="72" aria-hidden />
    </Link>
  )
}
