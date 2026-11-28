import { useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import type { HubTab } from '@/types/profileHub'
import { PhoneAuthPanel } from './PhoneAuthPanel'
import './AccountMenu.css'

type AccountMenuProps = {
  onOpenProfileHub: (tab: HubTab) => void
}

export function AccountMenu({ onOpenProfileHub }: AccountMenuProps) {
  const { user, loading, logout } = useAuth()
  const { m } = useLocale()
  const [authOpen, setAuthOpen] = useState(false)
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
        <button
          type="button"
          className="account-menu__item account-menu__item--quiet"
          onClick={() => onOpenProfileHub('settings')}
        >
          {m.account.settings}
        </button>
        <button type="button" className="account-menu__signin" onClick={() => setAuthOpen(true)}>
          {m.account.signIn}
        </button>
        <PhoneAuthPanel open={authOpen} onClose={() => setAuthOpen(false)} />
      </div>
    )
  }

  return (
    <div className="account-menu">
      <button
        type="button"
        className="account-menu__trigger"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((v) => !v)}
      >
        {user.displayName}
      </button>
      {menuOpen ? (
        <div className="account-menu__popover" role="menu">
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