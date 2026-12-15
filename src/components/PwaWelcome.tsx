'use client'

import { useEffect, useState } from 'react'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { EgohexLogo } from '@/components/EgohexLogo'
import { isStandaloneDisplay } from '@/lib/pwa/platform'
import './PwaWelcome.css'

const SESSION_KEY = 'egohex.pwa.welcome.done'
const HOLD_MS = 1650
const EXIT_MS = 500

type Phase = 'hidden' | 'show' | 'exit'

export function PwaWelcome() {
  const [ready, setReady] = useState(false)
  const [phase, setPhase] = useState<Phase>('hidden')
  useBodyScrollLock(phase !== 'hidden')

  useEffect(() => {
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    const boot = document.documentElement
    if (!isStandaloneDisplay()) {
      boot.classList.remove('egohex-pwa-welcome-boot')
      return
    }
    if (sessionStorage.getItem(SESSION_KEY) === '1') {
      boot.classList.remove('egohex-pwa-welcome-boot')
      return
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      sessionStorage.setItem(SESSION_KEY, '1')
      boot.classList.remove('egohex-pwa-welcome-boot')
      return
    }

    setPhase('show')
    requestAnimationFrame(() => document.documentElement.classList.remove('egohex-pwa-welcome-boot'))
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

  return (
    <div
      className={`pwa-welcome${phase === 'exit' ? ' pwa-welcome--exit' : ''}`}
      role="presentation"
      aria-hidden="true"
    >
      <div className="pwa-welcome__mark">
        <EgohexLogo size={58} className="pwa-welcome__logo" />
        <p className="pwa-welcome__brand">EgoHex</p>
      </div>
    </div>
  )
}