'use client'

import { useEffect, useState } from 'react'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { EgohexLogo } from '@/components/EgohexLogo'
import './PwaWelcome.css'

const SESSION_KEY = 'egohex.pwa.welcome.done'
const HOLD_MS = 1650
const EXIT_MS = 500

type Phase = 'hidden' | 'show' | 'exit'

export function PwaWelcome() {
  const [phase, setPhase] = useState<Phase>('hidden')
  useBodyScrollLock(phase !== 'hidden')

  useEffect(() => {
    // 根布局已在首屏判断独立模式和会话标记，存储不可读时不会设置启动类。
    const boot = document.documentElement
    if (!boot.classList.contains('egohex-pwa-welcome-boot')) return
    let hold: number
    let exit: number
    const frame = requestAnimationFrame(() => {
      boot.classList.remove('egohex-pwa-welcome-boot')
      try {
        sessionStorage.setItem(SESSION_KEY, '1')
      } catch {
        // 存储不可写时跳过动画，不能让启动遮罩锁住页面。
        return
      }
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      setPhase('show')
      hold = window.setTimeout(() => {
        setPhase('exit')
        exit = window.setTimeout(() => setPhase('hidden'), EXIT_MS)
      }, HOLD_MS)
    })
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(hold)
      clearTimeout(exit)
    }
  }, [])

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
