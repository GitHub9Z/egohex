import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Bell,
  ChevronDown,
  CreditCard,
  LogOut,
  MessageSquare,
  Newspaper,
  Zap,
  Receipt,
  Settings,
  UserRound,
  Users,
} from 'lucide-react'
import { fetchUnreadCount } from '@/api/social'
import { useH5Stack } from '@/hooks/useH5Stack'
import { hubHref, hubPath } from '@/lib/dmDeepLink'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { fetchEcoinBalance } from '@/api/networkPurchase'
import { AvatarImage } from '@/components/AvatarImage'
import { ECoinDisplay } from '@/components/ECoinDisplay'
import { Skeleton } from '@/components/ui/Skeleton'
import { buildUserCardView, defaultAvatarForUser, loadUserCardAsync } from '@/lib/userCard'
import type { HubTab } from '@/types/profileHub'
import './AccountMenu.css'
import '@/styles/ecoin.css'

type AccountMenuProps = {
  overlayOpen?: boolean
  /** 首页传入时在当前页打开「我的身份」；独立页面不传，跳回首页打开 */
  onOpenProfileHub?: (tab: HubTab) => void
  onRequestSignIn: () => void
}

type MenuSnapshot = {
  image?: string
  role: string
  totalValue: number
  isPublicAccount: boolean
}

/** 仅桌面精细指针悬停；触摸端用 click，避免 mouseenter+click 抵消导致要点两次 */
const HOVER_MENU_MQ = '(hover: hover) and (pointer: fine)'

const MENU_ITEMS: { tab: HubTab; Icon: typeof CreditCard; labelKey: 'card' | 'network' | 'messages' | 'settings' }[] = [
  { tab: 'card', Icon: CreditCard, labelKey: 'card' },
  { tab: 'network', Icon: Users, labelKey: 'network' },
  { tab: 'messages', Icon: MessageSquare, labelKey: 'messages' },
  { tab: 'settings', Icon: Settings, labelKey: 'settings' },
]

export function AccountMenu({ overlayOpen = false, onOpenProfileHub, onRequestSignIn }: AccountMenuProps) {
  const { user, loading, logout } = useAuth()
  const { m, locale } = useLocale()
  const router = useRouter()
  const h5 = useH5Stack()
  const rootRef = useRef<HTMLDivElement>(null)
  const [unread, setUnread] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [hoverCapable, setHoverCapable] = useState(false)
  const [balance, setBalance] = useState<number | null>(null)
  const [snapshot, setSnapshot] = useState<MenuSnapshot | null>(null)
  const [triggerImage, setTriggerImage] = useState<{ userId: string; src: string } | null>(null)
  const [panelLoading, setPanelLoading] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia(HOVER_MENU_MQ)
    const sync = () => setHoverCapable(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (overlayOpen) setMenuOpen(false)
  }, [overlayOpen])

  useEffect(() => {
    if (!menuOpen || hoverCapable) return
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [menuOpen, hoverCapable])

  // 入口头像在菜单打开前就要显示，登录后先单独取一次名片头像
  useEffect(() => {
    if (!user) return
    let cancelled = false
    void loadUserCardAsync(user, locale)
      .then((card) => {
        if (!cancelled) setTriggerImage({ userId: user.id, src: card.image })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [user, locale])

  useEffect(() => {
    if (!menuOpen || !user) return
    let cancelled = false
    setPanelLoading(snapshot === null)
    void (async () => {
      try {
        const [bal, card] = await Promise.all([
          fetchEcoinBalance().catch(() => null),
          loadUserCardAsync(user, locale).catch(() => null),
        ])
        if (cancelled) return
        setBalance(bal)
        if (card) {
          const view = buildUserCardView(user, card, locale)
          setSnapshot({
            image: view.image,
            role: view.role,
            totalValue: view.value.totalValue,
            isPublicAccount: Boolean(view.isPublicAccount),
          })
        } else {
          setSnapshot(null)
        }
      } finally {
        if (!cancelled) setPanelLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [menuOpen, user, locale])

  // 未读通知数：登录后取一次，之后页面可见时每分钟刷新
  useEffect(() => {
    if (!user) return
    let cancelled = false
    const tick = () => {
      if (document.visibilityState !== 'visible') return
      void fetchUnreadCount()
        .then((n) => {
          if (!cancelled) setUnread(n)
        })
        .catch(() => {})
    }
    tick()
    const timer = window.setInterval(tick, 60_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [user, menuOpen])

  const openHub = (tab: HubTab) => {
    if (h5) {
      router.push(hubPath(tab))
      return
    }
    if (onOpenProfileHub) onOpenProfileHub(tab)
    else router.push(hubHref(tab))
  }

  const closeAndOpen = (tab: HubTab) => {
    setMenuOpen(false)
    openHub(tab)
  }

  if (loading) {
    return (
      <div className="account-menu">
        <Skeleton className="account-menu__trigger-skel" aria-hidden />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="account-menu account-menu--guest">
        <button
          type="button"
          className="account-menu__signin account-menu__signin--muted"
          onClick={() => openHub('settings')}
        >
          {m.account.settings}
        </button>
        <button type="button" className="account-menu__signin" onClick={onRequestSignIn}>
          {m.account.signIn}
        </button>
      </div>
    )
  }

  return (
    <div className="account-menu" ref={rootRef}>
      <div
        className="account-menu__flyout"
        onMouseEnter={hoverCapable ? () => setMenuOpen(true) : undefined}
        onMouseLeave={hoverCapable ? () => setMenuOpen(false) : undefined}
      >
        <button
          type="button"
          className="account-menu__trigger"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          // 悬停设备上 mouseenter 已经展开，点击再切换会立刻收起
          onClick={() => setMenuOpen((v) => (hoverCapable ? true : !v))}
        >
          <AvatarImage
            src={
              snapshot?.image ||
              (triggerImage?.userId === user.id ? triggerImage.src : '') ||
              defaultAvatarForUser(user.id, user.displayName)
            }
            alt=""
            className="account-menu__trigger-avatar"
          />
          <span className="account-menu__trigger-name">{user.displayName}</span>
          {user && !menuOpen && unread > 0 ? <span className="account-menu__dot" aria-label={m.social.nav.notifications} /> : null}
          <ChevronDown className="account-menu__trigger-chevron" size={14} strokeWidth={2} aria-hidden />
        </button>
        {menuOpen ? (
          <div className="account-menu__popover" role="menu">
            <div className="account-menu__card">
              <p className="account-menu__card-name">{user.displayName}</p>
              <p className="account-menu__card-meta">
                {m.account.menuPhone} {user.phoneMasked}
              </p>
              {snapshot?.role.trim() ? (
                <p className="account-menu__card-role">{snapshot.role}</p>
              ) : null}
              {snapshot?.isPublicAccount ? (
                <span className="account-menu__badge">{m.account.publicBadge}</span>
              ) : null}
              <dl className="account-menu__stats">
                <div className="account-menu__stat">
                  <dt>{m.account.menuBalance}</dt>
                  <dd>
                    {panelLoading && balance == null ? (
                      <Skeleton className="account-menu__stat-skel" />
                    ) : balance != null ? (
                      <ECoinDisplay value={balance} variant="inline" locale={locale} />
                    ) : (
                      <span className="account-menu__stat-pending">—</span>
                    )}
                  </dd>
                </div>
                {snapshot ? (
                  <div className="account-menu__stat">
                    <dt>{m.account.menuNetworkValue}</dt>
                    <dd>
                      <ECoinDisplay value={snapshot.totalValue} variant="inline" locale={locale} />
                    </dd>
                  </div>
                ) : null}
              </dl>

              <div className="account-menu__nav">
                {MENU_ITEMS.map(({ tab, Icon, labelKey }) => (
                  <button
                    key={tab}
                    type="button"
                    role="menuitem"
                    className="account-menu__item"
                    onClick={() => closeAndOpen(tab)}
                  >
                    <Icon className="account-menu__item-icon" size={16} strokeWidth={1.75} aria-hidden />
                    <span>{m.account[labelKey]}</span>
                  </button>
                ))}
                <div className="account-menu__divider" role="separator" />
                <Link href={`/u/${user.id}`} role="menuitem" className="account-menu__item" onClick={() => setMenuOpen(false)}>
                  <UserRound className="account-menu__item-icon" size={16} strokeWidth={1.75} aria-hidden />
                  <span>{m.social.nav.myProfile}</span>
                </Link>
                <Link href="/feed" role="menuitem" className="account-menu__item" onClick={() => setMenuOpen(false)}>
                  <Newspaper className="account-menu__item-icon" size={16} strokeWidth={1.75} aria-hidden />
                  <span>{m.social.nav.feed}</span>
                </Link>
                <Link href="/notifications" role="menuitem" className="account-menu__item" onClick={() => setMenuOpen(false)}>
                  <Bell className="account-menu__item-icon" size={16} strokeWidth={1.75} aria-hidden />
                  <span>{m.social.nav.notifications}</span>
                  {unread > 0 ? <span className="account-menu__count">{unread > 99 ? '99+' : unread}</span> : null}
                </Link>
                <Link href="/wallet" role="menuitem" className="account-menu__item" onClick={() => setMenuOpen(false)}>
                  <Receipt className="account-menu__item-icon" size={16} strokeWidth={1.75} aria-hidden />
                  <span>{m.social.nav.wallet}</span>
                </Link>
                <Link href="/automations" role="menuitem" className="account-menu__item" onClick={() => setMenuOpen(false)}>
                  <Zap className="account-menu__item-icon" size={16} strokeWidth={1.75} aria-hidden />
                  <span>{m.social.automation.title}</span>
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  className="account-menu__item account-menu__item--quiet"
                  onClick={async () => {
                    setMenuOpen(false)
                    await logout()
                  }}
                >
                  <LogOut className="account-menu__item-icon" size={16} strokeWidth={1.75} aria-hidden />
                  <span>{m.account.signOut}</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}