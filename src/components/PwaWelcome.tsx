'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { useLocale } from '@/context/LocaleContext'
import { isStandaloneDisplay } from '@/lib/pwa/platform'
import './PwaWelcome.css'

const SESSION_KEY = 'egohex.pwa.welcome.done'
const HOLD_MS = 2200
const EXIT_MS = 560

const DOT_COUNT = 8

type Phase = 'hidden' | 'show' | 'exit'

export function PwaWelcome() {
  const { m } = useLocale()
  const [ready, setReady] = useState(false)
  const [phase, setPhase] = useState<Phase>('hidden')

  useEffect(() => {
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    if (!isStandaloneDisplay()) return
    if (sessionStorage.getItem(SESSION_KEY) === '1') return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      sessionStorage.setItem(SESSION_KEY, '1')
      return
    }

    setPhase('show')
    const hold = window.setTimeout(() => setPhase('exit'), HOLD_MS)
    return () => clearTimeout(hold)
  }, [ready])

  useEffect(() => {
    if (phase !== 'exit') return
    const done = window.setTimeout(() => {
      sessionStorage.setItem(SESSION_KEY, '1')
      setPhase('hidden')
    }, EXIT_MS)
    return () => clearTimeout(done)
  }, [phase])

  if (phase === 'hidden') return null

  const tagline = m.slogan.replace(/\s*\n\s*/g, ' ')

  return (
    <div
      className={`pwa-welcome${phase === 'exit' ? ' pwa-welcome--exit' : ''}`}
      role="presentation"
      aria-hidden="true"
    >
      <div className="pwa-welcome__glow" />
      <div className="pwa-welcome__stage">
        <div className="pwa-welcome__orbit" aria-hidden="true">
          {Array.from({ length: DOT_COUNT }, (_, i) => (
            <span
              key={i}
              className="pwa-welcome__dot"
              style={{ '--i': i } as CSSProperties}
            />
          ))}
        </div>
        <img
          className="pwa-welcome__logo"
          src="/pwa/apple-touch-icon.png"
          alt=""
          width={88}
          height={88}
          decoding="async"
        />
      </div>
      <p className="pwa-welcome__brand">EgoHex</p>
      <p className="pwa-welcome__tagline">{tagline}</p>
    </div>
  )
}