import { useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { PhoneAuthPanel } from './PhoneAuthPanel'
import './AccountMenu.css'

type AccountMenuProps = {
  onOpenProfileHub: (tab: 'card' | 'network') => void
}

export function AccountMenu({ onOpenProfileHub }: AccountMenuProps) {
  const { user, loading, logout } = useAuth()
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
      <div className="account-menu">
        <button type="button" className="account-menu__signin" onClick={() => setAuthOpen(true)}>
          登录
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
            名片
          </button>
          <button
            type="button"
            className="account-menu__item"
            onClick={() => {
              setMenuOpen(false)
              onOpenProfileHub('network')
            }}
          >
            人脉
          </button>
          <button
            type="button"
            className="account-menu__item account-menu__item--quiet"
            onClick={async () => {
              setMenuOpen(false)
              await logout()
            }}
          >
            退出
          </button>
        </div>
      ) : null}
    </div>
  )
}