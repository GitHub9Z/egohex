'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MessageCircle, Newspaper, Search, UserRound, Users } from 'lucide-react'
import { useLocale } from '@/context/LocaleContext'
import { useH5Stack } from '@/hooks/useH5Stack'
import { isH5TabRoute } from '@/lib/h5Nav'
import './H5TabBar.css'

export function H5TabBar() {
  const h5 = useH5Stack()
  const pathname = usePathname() ?? '/'
  const { m } = useLocale()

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
          <Newspaper size={22} strokeWidth={1.5} />
          <span className="h5-tab-bar__mark" />
        </span>
        <span className="h5-tab-bar__label">{tabs.feed}</span>
      </Link>
      <Link href="/network" prefetch className={`h5-tab-bar__item${networkActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <Users size={22} strokeWidth={1.5} />
          <span className="h5-tab-bar__mark" />
        </span>
        <span className="h5-tab-bar__label">{tabs.network}</span>
      </Link>
      <Link
        href="/"
        prefetch
        className={`h5-tab-bar__item${searchActive ? ' is-active' : ''}`}
        aria-current={searchActive ? 'page' : undefined}
      >
        <span className="h5-tab-bar__icon" aria-hidden>
          <Search size={22} strokeWidth={1.5} />
          <span className="h5-tab-bar__mark" />
        </span>
        <span className="h5-tab-bar__label">{tabs.search}</span>
      </Link>
      <Link href="/messages" prefetch className={`h5-tab-bar__item${messagesActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <MessageCircle size={22} strokeWidth={1.5} />
          <span className="h5-tab-bar__mark" />
        </span>
        <span className="h5-tab-bar__label">{tabs.messages}</span>
      </Link>
      <Link href="/me" prefetch className={`h5-tab-bar__item${meActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <UserRound size={22} strokeWidth={1.5} />
          <span className="h5-tab-bar__mark" />
        </span>
        <span className="h5-tab-bar__label">{tabs.me}</span>
      </Link>
    </nav>
  )
}