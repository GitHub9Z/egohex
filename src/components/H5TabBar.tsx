'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, MessageCircle, Newspaper, Search, UserCircle } from 'lucide-react'
import { useLocale } from '@/context/LocaleContext'
import { useH5Stack } from '@/hooks/useH5Stack'
import { hubHref } from '@/lib/dmDeepLink'
import './H5TabBar.css'

const TAB_PATHS = new Set(['/', '/feed'])

function tabActive(pathname: string, tab: string): boolean {
  if (tab === 'feed') return pathname === '/feed' || pathname.startsWith('/feed/')
  if (tab === 'search') return pathname === '/'
  return false
}

export function H5TabBar() {
  const h5 = useH5Stack()
  const pathname = usePathname() ?? '/'
  const { m } = useLocale()

  if (!h5 || !TAB_PATHS.has(pathname)) return null

  const tabs = m.appTabs

  return (
    <nav className="h5-tab-bar" aria-label={tabs.aria}>
      <Link
        href="/feed"
        className={`h5-tab-bar__item${tabActive(pathname, 'feed') ? ' is-active' : ''}`}
      >
        <Newspaper size={22} strokeWidth={1.85} aria-hidden />
        <span>{tabs.feed}</span>
      </Link>
      <Link href={hubHref('network')} className="h5-tab-bar__item">
        <Home size={22} strokeWidth={1.85} aria-hidden />
        <span>{tabs.network}</span>
      </Link>
      <Link
        href="/"
        className={`h5-tab-bar__item h5-tab-bar__item--center${tabActive(pathname, 'search') ? ' is-active' : ''}`}
        aria-current={tabActive(pathname, 'search') ? 'page' : undefined}
      >
        <span className="h5-tab-bar__fab" aria-hidden>
          <Search size={26} strokeWidth={2.1} />
        </span>
        <span>{tabs.search}</span>
      </Link>
      <Link href={hubHref('messages')} className="h5-tab-bar__item">
        <MessageCircle size={22} strokeWidth={1.85} aria-hidden />
        <span>{tabs.messages}</span>
      </Link>
      <Link href={hubHref('card')} className="h5-tab-bar__item">
        <UserCircle size={22} strokeWidth={1.85} aria-hidden />
        <span>{tabs.me}</span>
      </Link>
    </nav>
  )
}