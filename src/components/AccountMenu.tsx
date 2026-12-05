import { useEffect, useState } from 'react'
import { CreditCard, LogOut, MessageSquare, Settings, Users } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { fetchEcoinBalance } from '@/api/networkPurchase'
import { ECoinDisplay } from '@/components/ECoinDisplay'
import { Skeleton } from '@/components/ui/Skeleton'
import { buildUserCardView, loadUserCardAsync } from '@/lib/userCard'
import type { HubTab } from '@/types/profileHub'
import './AccountMenu.css'
import '@/styles/ecoin.css'

type AccountMenuProps = {
  overlayOpen?: boolean
  onOpenProfileHub: (tab: HubTab) => void
  onRequestSignIn: () => void
}

type MenuSnapshot = {
  role: string
  totalValue: number
  isPublicAccount: boolean
}

const MENU_ITEMS: { tab: HubTab; Icon: typeof CreditCard; labelKey: 'card' | 'network' | 'messages' | 'settings' }[] = [
  { tab: 'card', Icon: CreditCard, labelKey: 'card' },
  { tab: 'network', Icon: Users, labelKey: 'network' },
  { tab: 'messages', Icon: MessageSquare, labelKey: 'messages' },
  { tab: 'settings', Icon: Settings, labelKey: 'settings' },
]

export function AccountMenu({ overlayOpen = false, onOpenProfileHub, onRequestSignIn }: AccountMenuProps) {
  const { user, loading, logout } = useAuth()
  const { m, locale } = useLocale()
  const [menuOpen, setMenuOpen] = useState(false)
  const [balance, setBalance] = useState<number | null>(null)
  const [snapshot, setSnapshot] = useState<MenuSnapshot | null>(null)
  const [panelLoading, setPanelLoading] = useState(false)

  useEffect(() => {
    if (overlayOpen) setMenuOpen(false)
  }, [overlayOpen])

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

  const closeAndOpen = (tab: HubTab) => {
    setMenuOpen(false)
    onOpenProfileHub(tab)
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
          onClick={() => onOpenProfileHub('settings')}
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
    <div className="account-menu">
      <div
        className="account-menu__flyout"
        onMouseEnter={() => setMenuOpen(true)}
        onMouseLeave={() => setMenuOpen(false)}
      >
        <button
          type="button"
          className="account-menu__trigger"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onFocus={() => setMenuOpen(true)}
          onBlur={(e) => {
            if (!e.currentTarget.parentElement?.contains(e.relatedTarget as Node)) {
              setMenuOpen(false)
            }
          }}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {user.displayName}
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