'use client'

import { Bell, House, MessagesSquare, Search, UserRound, Users } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import type { HubTab } from '@/types/profileHub'
import { AppBrand } from './AppBrand'
import { AccountMenu } from './AccountMenu'
import './AppHeader.css'

type AppHeaderProps = {
  actions?: ReactNode
  overlayOpen?: boolean
  onOpenProfileHub?: (tab: HubTab) => void
  onRequestSignIn?: () => void
}

const links = [
  ['/feed', 'feed', House],
  ['/network', 'network', Users],
  ['/app', 'search', Search],
  ['/messages', 'messages', MessagesSquare],
  ['/me', 'me', UserRound],
] as const

export function AppHeader({ actions, overlayOpen, onOpenProfileHub, onRequestSignIn }: AppHeaderProps) {
  const { m } = useLocale()
  const { user, requestSignIn } = useAuth()
  const path = usePathname()
  return (
    <header className="app-header">
      <AppBrand />
      <nav aria-label={m.appTabs.aria} className="app-header__nav">
        {links.map(([href, key, Icon]) => (
          <Link key={href} href={href} aria-current={path === href || path.startsWith(href + '/') ? 'page' : undefined}
            title={m.appTabs[key]} aria-label={m.appTabs[key]}>
            <Icon size={18} aria-hidden />
            <span>{m.appTabs[key]}</span>
          </Link>
        ))}
      </nav>
      <div className="app-header__tools">
        {actions}
        {user && (
          <Link href="/notifications" aria-label={m.social.nav.notifications} title={m.social.nav.notifications}
            aria-current={path === '/notifications' ? 'page' : undefined}>
            <Bell size={19} aria-hidden />
          </Link>
        )}
        <AccountMenu
          overlayOpen={overlayOpen}
          onOpenProfileHub={onOpenProfileHub}
          onRequestSignIn={onRequestSignIn ?? (() => requestSignIn())}
        />
      </div>
    </header>
  )
}
