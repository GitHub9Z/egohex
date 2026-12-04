'use client'

import { useMemo } from 'react'
import { motion } from 'framer-motion'
import './UnlockCelebration.css'

const COLORS = ['#eab308', '#f59e0b', '#f43f5e', '#3b82f6', '#22c55e', '#a855f7', '#14b8a6', '#f97316']

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Piece = {
  id: number
  x: number
  y: number
  rotate: number
  color: string
  w: number
  h: number
  delay: number
  duration: number
  ribbon: boolean
}

export function UnlockCelebration({ burstKey }: { burstKey: number }) {
  const pieces = useMemo(() => {
    if (burstKey <= 0) return [] as Piece[]
    const rnd = mulberry32(burstKey * 97_31)
    return Array.from({ length: 56 }, (_, id) => {
      const ribbon = rnd() > 0.45
      const angle = rnd() * Math.PI * 2
      const dist = 80 + rnd() * 160
      return {
        id,
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist * 0.85 - 40 - rnd() * 80,
        rotate: rnd() * 720 - 360,
        color: COLORS[Math.floor(rnd() * COLORS.length)]!,
        w: ribbon ? 4 + rnd() * 3 : 5 + rnd() * 5,
        h: ribbon ? 16 + rnd() * 14 : 6 + rnd() * 6,
        delay: rnd() * 0.15,
        duration: 1.35 + rnd() * 0.75,
        ribbon,
      }
    })
  }, [burstKey])

  if (!pieces.length) return null

  return (
    <div className="unlock-celebration" aria-hidden>
      <div className="unlock-celebration__burst">
        {pieces.map((p) => (
          <motion.span
            key={`${burstKey}-${p.id}`}
            className={`unlock-celebration__piece${p.ribbon ? ' unlock-celebration__piece--ribbon' : ''}`}
            style={{
              backgroundColor: p.color,
              width: p.w,
              height: p.h,
            }}
            initial={{ x: 0, y: 0, opacity: 0, rotate: 0, scale: 0.3 }}
            animate={{
              x: p.x,
              y: p.y,
              opacity: [0, 1, 1, 0],
              rotate: p.rotate,
              scale: [0.3, 1, 1, 0.5],
            }}
            transition={{
              duration: p.duration,
              delay: p.delay,
              ease: [0.22, 0.61, 0.36, 1],
            }}
          />
        ))}
      </div>
    </div>
  )
}