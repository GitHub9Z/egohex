'use client'

import { useCallback, useEffect, useState } from 'react'
import { createAnotherAccount, deactivateAccount, fetchMyAccounts, switchAccount } from '@/api/auth'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/components/Toast'
import './AccountSettings.css'

type Row = { id: string; displayName: string; image?: string }

export function AccountSettings({ showDeactivate = true }: { showDeactivate?: boolean }) {
  const { login, logout } = useAuth()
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
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const switchTo = async (id: string) => {
    if (busy || id === currentId) return
    setBusy(true)
    try {
      login(await switchAccount(id))
      window.location.reload()
    } catch (e) {
      toast(e instanceof Error ? e.message : '切换失败')
    } finally {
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
    } finally {
      setBusy(false)
    }
  }

  const deactivate = async () => {
    if (!window.confirm('注销后该账号将无法登录，相关数据会保留但不可访问。确定注销？')) return
    setBusy(true)
    try {
      await deactivateAccount()
      await logout()
      window.location.assign('/')
    } catch (e) {
      toast(e instanceof Error ? e.message : '注销失败')
      setBusy(false)
    }
  }

  return (
    <section className="account-settings">
      <h3 className="account-settings__title">账号</h3>
      <ul className="account-settings__list">
        {rows.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              className="account-settings__account"
              disabled={busy}
              onClick={() => void switchTo(a.id)}
            >
              {a.image ? <img src={a.image} alt="" /> : <span className="account-settings__ph" />}
              <span>{a.displayName}</span>
              {a.id === currentId ? <em>当前</em> : null}
            </button>
          </li>
        ))}
      </ul>
      <div className="account-settings__actions">
        <button type="button" disabled={busy} onClick={() => void create()}>
          新建账号
        </button>
        {showDeactivate ? (
          <button type="button" className="is-danger" disabled={busy} onClick={() => void deactivate()}>
            注销当前账号
          </button>
        ) : null}
      </div>
    </section>
  )
}
