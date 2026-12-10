'use client'

import { useCallback, useEffect, useState } from 'react'
import { Globe2, KeyRound, RefreshCw, Trash2 } from 'lucide-react'
import { api } from '@/api/http'
import { LanguagePicker } from '@/components/LanguagePicker'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/components/Toast'
import { deactivateAccount } from '@/api/auth'
import '@/components/MeAppHome.css'
import './CompactSettings.css'

export function CompactSettings() {
  const { logout } = useAuth()
  const { toast } = useToast()
  const [key, setKey] = useState<{ key: string; prefix: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    void api<{ key: string; prefix: string }>('/api/keys/current')
      .then(setKey)
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const reset = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await api<{ key: { key: string; prefix: string } }>('/api/keys/reset', { method: 'POST' })
      setKey(res.key)
      load()
      toast('AccessKey 已重置')
    } catch (e) {
      toast(e instanceof Error ? e.message : '重置失败')
    } finally {
      setBusy(false)
    }
  }

  const deactivate = async () => {
    if (!window.confirm('注销后当前账号将无法登录，确定继续？')) return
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
    <div className="me-app-home compact-settings">
      <section className="me-app-home__group">
        <div className="me-app-home__row">
          <span className="me-app-home__row-icon"><KeyRound size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">AccessKey</span>
          <span className="compact-settings__meta">{key ? key.prefix : '生成中…'}</span>
        </div>
        <button type="button" className="me-app-home__row me-app-home__row--btn" disabled={busy} onClick={() => void reset()}>
          <span className="me-app-home__row-icon"><RefreshCw size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">重置 AccessKey</span>
        </button>
      </section>

      {key ? (
        <section className="compact-settings__key">
          <p>AccessKey</p>
          <code>{key.key}</code>
          <button type="button" onClick={() => void navigator.clipboard.writeText(key.key).then(() => toast('已复制'))}>
            复制
          </button>
        </section>
      ) : null}

      <section className="me-app-home__group">
        <div className="me-app-home__row">
          <span className="me-app-home__row-icon"><Globe2 size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">界面语言</span>
        </div>
        <div className="compact-settings__picker">
          <LanguagePicker variant="panel" />
        </div>
      </section>

      <section className="me-app-home__group me-app-home__group--last">
        <button type="button" className="me-app-home__row me-app-home__row--btn compact-settings__danger" disabled={busy} onClick={() => void deactivate()}>
          <span className="me-app-home__row-icon"><Trash2 size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">注销当前账号</span>
        </button>
      </section>
    </div>
  )
}
