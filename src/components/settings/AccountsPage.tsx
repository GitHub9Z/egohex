'use client'

import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { createAnotherAccount, fetchMyAccounts, switchAccount } from '@/api/auth'
import { AvatarImage } from '@/components/AvatarImage'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/components/Toast'
import '@/components/MeAppHome.css'
import './AccountsPage.css'

type Row = { id: string; displayName: string; image?: string; unread?: number }

export function AccountsPage() {
  const { login } = useAuth()
  const { toast } = useToast()
  const [rows, setRows] = useState<Row[]>([])
  const [currentId, setCurrentId] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    void fetchMyAccounts()
      .then((r) => {
        setRows(r.accounts)
        setCurrentId(r.currentId)
      })
      .catch((e) => toast(e instanceof Error ? e.message : '加载失败'))
  }, [toast])

  useEffect(() => {
    load()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load()
    }, 10_000)
    return () => window.clearInterval(timer)
  }, [load])

  const switchTo = async (id: string) => {
    if (busy || id === currentId) return
    setBusy(true)
    try {
      login(await switchAccount(id))
      window.location.reload()
    } catch (e) {
      toast(e instanceof Error ? e.message : '切换失败')
      setBusy(false)
    }
  }

  const create = async () => {
    if (busy) return
    setBusy(true)
    try {
      login(await createAnotherAccount())
      window.location.reload()
    } catch (e) {
      toast(e instanceof Error ? e.message : '新建失败')
      setBusy(false)
    }
  }

  const current = rows.find((r) => r.id === currentId)
  const others = rows.filter((r) => r.id !== currentId)

  return (
    <div className="me-app-home accounts-page">
      {current ? (
        <section className="accounts-page__hero">
          {current.image ? (
            <AvatarImage src={current.image} alt="" className="accounts-page__hero-avatar" />
          ) : (
            <span className="accounts-page__hero-avatar accounts-page__hero-avatar--ph" />
          )}
          <div>
            <p className="accounts-page__hero-label">当前账号</p>
            <h2 className="accounts-page__hero-name">{current.displayName}</h2>
          </div>
          {current.unread ? <span className="accounts-page__badge">{current.unread > 99 ? '99+' : current.unread}</span> : null}
        </section>
      ) : null}

      {others.length ? (
        <section className="me-app-home__group">
          <p className="accounts-page__group-title">切换账号</p>
          {others.map((a) => (
            <button
              key={a.id}
              type="button"
              className="me-app-home__row me-app-home__row--btn"
              disabled={busy}
              onClick={() => void switchTo(a.id)}
            >
              {a.image ? (
                <AvatarImage src={a.image} alt="" className="accounts-page__avatar" />
              ) : (
                <span className="accounts-page__avatar accounts-page__avatar--ph" />
              )}
              <span className="me-app-home__row-label">{a.displayName}</span>
              {a.unread ? <span className="accounts-page__badge">{a.unread > 99 ? '99+' : a.unread}</span> : null}
            </button>
          ))}
        </section>
      ) : null}

      <section className="me-app-home__group me-app-home__group--last">
        <button type="button" className="me-app-home__row me-app-home__row--btn" disabled={busy} onClick={() => void create()}>
          <span className="me-app-home__row-icon" aria-hidden>
            <Plus size={20} strokeWidth={1.6} />
          </span>
          <span className="me-app-home__row-label">新建账号</span>
        </button>
      </section>

      <p className="accounts-page__hint">
        同一个手机号下的账号彼此独立，切换后回到当前账号。
      </p>
    </div>
  )
}
