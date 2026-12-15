'use client'

import { House, MessagesSquare, Search, UserRound, Users } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { useInboxUnread } from '@/hooks/useInboxUnread'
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
  const { requestSignIn } = useAuth()
  const unread = useInboxUnread(true)
  const path = usePathname()
  const inMessages = path === '/notifications' || path === '/requests'
  return (
    <header className="app-header">
      <AppBrand />
      <nav aria-label={m.appTabs.aria} className="app-header__nav">
        {links.map(([href, key, Icon]) => (
          <Link key={href} href={href} aria-current={path === href || path.startsWith(href + '/') || (key === 'messages' && inMessages) ? 'page' : undefined}
            title={m.appTabs[key]} aria-label={key === 'messages' && unread ? `${m.appTabs[key]} · ${m.messages.unread(unread)}` : m.appTabs[key]}>
            <Icon size={18} aria-hidden />
            <span>{m.appTabs[key]}</span>
            {key === 'messages' && unread > 0 && (
              <small className="app-header__badge" aria-hidden>{unread > 99 ? '99+' : unread}</small>
            )}
          </Link>
        ))}
      </nav>
      <div className="app-header__tools">
        {actions}
        <AccountMenu
          overlayOpen={overlayOpen}
          onOpenProfileHub={onOpenProfileHub}
          onRequestSignIn={onRequestSignIn ?? (() => requestSignIn())}
        />
      </div>
    </header>
  )
}
