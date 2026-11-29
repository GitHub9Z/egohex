import { useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import type { HubTab } from '@/types/profileHub'
import './AccountMenu.css'

type AccountMenuProps = {
  onOpenProfileHub: (tab: HubTab) => void
  onRequestSignIn: () => void
}

export function AccountMenu({ onOpenProfileHub, onRequestSignIn }: AccountMenuProps) {
  const { user, loading, logout } = useAuth()
  const { m } = useLocale()
  const [menuOpen, setMenuOpen] = useState(false)

  if (loading) {
    return (
      <div className="account-menu">
        <span className="account-menu--loading" aria-hidden>
          ···
        </span>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="account-menu account-menu--guest">
        <button type="button" className="account-menu__signin" onClick={onRequestSignIn}>
          {m.account.signIn}
        </button>
      </div>
    )
  }

  return (
    <div
      className="account-menu"
      onMouseLeave={() => setMenuOpen(false)}
    >
      <button
        type="button"
        className="account-menu__trigger"
        aria-expanded={menuOpen}
        onMouseEnter={() => setMenuOpen(true)}
        onFocus={() => setMenuOpen(true)}
        onClick={() => setMenuOpen((v) => !v)}
      >
        {user.displayName}
      </button>
      {menuOpen ? (
        <div
          className="account-menu__popover"
          role="menu"
          onMouseEnter={() => setMenuOpen(true)}
        >
          <button
            type="button"
            className="account-menu__item"
            onClick={() => {
              setMenuOpen(false)
              onOpenProfileHub('card')
            }}
          >
            {m.account.card}
          </button>
          <button
            type="button"
            className="account-menu__item"
            onClick={() => {
              setMenuOpen(false)
              onOpenProfileHub('network')
            }}
          >
            {m.account.network}
          </button>
          <button
            type="button"
            className="account-menu__item"
            onClick={() => {
              setMenuOpen(false)
              onOpenProfileHub('settings')
            }}
          >
            {m.account.settings}
          </button>
          <button
            type="button"
            className="account-menu__item account-menu__item--quiet"
            onClick={async () => {
              setMenuOpen(false)
              await logout()
            }}
          >
            {m.account.signOut}
          </button>
        </div>
      ) : null}
    </div>
  )
}