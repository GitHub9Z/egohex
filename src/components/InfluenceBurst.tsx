'use client'

import { useEffect, useState } from 'react'
import './InfluenceBurst.css'

type Burst = { id: number; amount: number; text: string }
export const INFLUENCE_EVENT = 'egohex:influence-gain'

export function emitInfluenceGain(amount: number, text = '行业影响力') {
  window.dispatchEvent(new CustomEvent(INFLUENCE_EVENT, { detail: { amount, text } }))
}

export function InfluenceBurst() {
  const [burst, setBurst] = useState<Burst | null>(null)
  useEffect(() => {
    let timer = 0
    const onGain = (event: Event) => {
      const detail = (event as CustomEvent<{ amount?: number; text?: string }>).detail ?? {}
      const amount = Math.max(1, Math.round(Number(detail.amount) || 0))
      setBurst({ id: Date.now(), amount, text: detail.text || '行业影响力' })
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setBurst(null), 1800)
    }
    window.addEventListener(INFLUENCE_EVENT, onGain)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener(INFLUENCE_EVENT, onGain)
    }
  }, [])
  if (!burst) return null
  return (
    <div className="influence-burst" key={burst.id} role="status" aria-live="polite">
      <span className="influence-burst__ring" aria-hidden />
      <strong>+{burst.amount}</strong>
      <span>{burst.text}</span>
    </div>
  )
}
