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

type KeyRow = { id: string; prefix: string; createdAt: string; revoked: boolean }

export function CompactSettings() {
  const { logout } = useAuth()
  const { toast } = useToast()
  const [keys, setKeys] = useState<KeyRow[]>([])
  const [newKey, setNewKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    void api<{ keys: KeyRow[] }>('/api/keys')
      .then((r) => setKeys(r.keys.filter((k) => !k.revoked)))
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
      setNewKey(res.key.key)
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

  const active = keys[0]

  return (
    <div className="me-app-home compact-settings">
      <section className="me-app-home__group">
        <div className="me-app-home__row">
          <span className="me-app-home__row-icon"><KeyRound size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">AccessKey</span>
          <span className="compact-settings__meta">{active ? active.prefix : '未生成'}</span>
        </div>
        <button type="button" className="me-app-home__row me-app-home__row--btn" disabled={busy} onClick={() => void reset()}>
          <span className="me-app-home__row-icon"><RefreshCw size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">{active ? '重置 AccessKey' : '生成 AccessKey'}</span>
        </button>
      </section>

      {newKey ? (
        <section className="compact-settings__key">
          <p>新 Key 只显示一次，请立即保存：</p>
          <code>{newKey}</code>
          <button type="button" onClick={() => void navigator.clipboard.writeText(newKey).then(() => toast('已复制'))}>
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
