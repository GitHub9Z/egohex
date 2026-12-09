'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { House, MessageCircle, UserRound, Users } from 'lucide-react'
import { useLocale } from '@/context/LocaleContext'
import { EgohexLogo } from '@/components/EgohexLogo'
import { useH5Stack } from '@/hooks/useH5Stack'
import { isH5TabRoute } from '@/lib/h5Nav'
import './H5TabBar.css'

export function H5TabBar() {
  const h5 = useH5Stack()
  const pathname = usePathname() ?? '/'
  const router = useRouter()
  const { m } = useLocale()
  const holdTimer = useRef<number | null>(null)
  const longPressed = useRef(false)
  const [holding, setHolding] = useState(false)

  const clearHold = () => {
    if (holdTimer.current) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }

  const startHold = () => {
    longPressed.current = false
    setHolding(true)
    clearHold()
    holdTimer.current = window.setTimeout(() => {
      longPressed.current = true
      if (pathname === '/') window.dispatchEvent(new Event('egohex:voice-hold-start'))
      else router.push('/')
    }, 300)
  }

  const endHold = () => {
    clearHold()
    setHolding(false)
    if (longPressed.current && pathname === '/') {
      window.dispatchEvent(new Event('egohex:voice-hold-end'))
    }
  }

  if (!h5 || !isH5TabRoute(pathname)) return null

  const tabs = m.appTabs
  const feedActive = pathname === '/feed' || pathname.startsWith('/feed/')
  const searchActive = pathname === '/'
  const networkActive = pathname === '/network' || pathname.startsWith('/network/')
  const messagesActive = pathname === '/messages' || pathname.startsWith('/messages/')
  const meActive = pathname === '/me' || pathname.startsWith('/me/')

  return (
    <nav className="h5-tab-bar" aria-label={tabs.aria}>
      <Link href="/feed" prefetch className={`h5-tab-bar__item${feedActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <House size={22} strokeWidth={1.5} />
        </span>
        <span className="h5-tab-bar__label">{tabs.feed}</span>
      </Link>
      <Link href="/network" prefetch className={`h5-tab-bar__item${networkActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <Users size={22} strokeWidth={1.5} />
        </span>
        <span className="h5-tab-bar__label">{tabs.network}</span>
      </Link>
      <Link
        href="/"
        prefetch
        className={`h5-tab-bar__item h5-tab-bar__item--primary${searchActive ? ' is-active' : ''}${holding ? ' is-holding' : ''}`}
        aria-label={tabs.search}
        aria-current={searchActive ? 'page' : undefined}
        onPointerDown={startHold}
        onPointerUp={endHold}
        onPointerLeave={endHold}
        onPointerCancel={endHold}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (longPressed.current) {
            e.preventDefault()
            longPressed.current = false
          }
        }}
      >
        <span className="h5-tab-bar__icon" aria-hidden>
          <EgohexLogo size={34} />
        </span>
        {holding ? <span className="h5-tab-bar__voice-pill">松开发送</span> : null}
      </Link>
      <Link href="/messages" prefetch className={`h5-tab-bar__item${messagesActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <MessageCircle size={22} strokeWidth={1.5} />
        </span>
        <span className="h5-tab-bar__label">{tabs.messages}</span>
      </Link>
      <Link href="/me" prefetch className={`h5-tab-bar__item${meActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <UserRound size={22} strokeWidth={1.5} />
        </span>
        <span className="h5-tab-bar__label">{tabs.me}</span>
      </Link>
    </nav>
  )
}