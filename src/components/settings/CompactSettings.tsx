'use client'

import { useCallback, useEffect, useState } from 'react'
import { EyeOff, Globe2, KeyRound, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { api } from '@/api/http'
import { copyText } from '@/lib/clipboard'
import { LOCALE_LABELS, LOCALES } from '@/i18n'
import { FeedBlacklist } from './FeedBlacklist'
import { Select } from '@/components/ui/Select'
import { useLocale } from '@/context/LocaleContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/components/Toast'
import { deactivateAccount } from '@/api/auth'
import { useConfirm } from '@/hooks/useConfirm'
import '@/components/MeAppHome.css'
import './CompactSettings.css'

export function CompactSettings() {
  const { logout, user } = useAuth()
  const { locale, setLocale } = useLocale()
  const { toast } = useToast()
  const [key, setKey] = useState<{ key: string; prefix: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [publicOn, setPublicOn] = useState(true)
  const [hideFollowStats, setHideFollowStats] = useState(false)
  const [aiOn, setAiOn] = useState(true)
  const { ask, dialog: confirmDialog } = useConfirm()

  const load = useCallback(() => {
    void api<{ key: string; prefix: string }>('/api/keys/current')
      .then(setKey)
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
    void api<{ card: { isPublicAccount?: boolean } | null }>('/api/profile/card')
      .then((r) => setPublicOn(Boolean(r.card?.isPublicAccount ?? true)))
      .catch(() => {})
    void api<{ hideFollowStats: boolean }>('/api/profile/follow-stats')
      .then((r) => setHideFollowStats(Boolean(r.hideFollowStats)))
      .catch(() => {})
    void api<{ enabled: boolean }>('/api/agent/blog')
      .then((r) => setAiOn(r.enabled))
      .catch(() => {})
  }, [load])

  const togglePublic = async () => {
    const next = !publicOn
    setPublicOn(next)
    try {
      await api('/api/profile/public-account', { body: { action: next ? 'enable' : 'disable' } })
    } catch (e) {
      setPublicOn(!next)
      toast(e instanceof Error ? e.message : '设置失败')
    }
  }

  const toggleHideFollowStats = async () => {
    const next = !hideFollowStats
    setHideFollowStats(next)
    try {
      await api('/api/profile/follow-stats', { method: 'PUT', body: { hideFollowStats: next } })
    } catch (e) {
      setHideFollowStats(!next)
      toast(e instanceof Error ? e.message : '设置失败')
    }
  }

  const toggleAi = async () => {
    const next = !aiOn
    setAiOn(next)
    try {
      await api('/api/agent/blog', { method: 'PUT', body: { enabled: next } })
    } catch (e) {
      setAiOn(!next)
      toast(e instanceof Error ? e.message : '设置失败')
    }
  }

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
    const ok = await ask({
      title: '注销当前账号',
      description: '注销后当前账号将无法登录，确定继续？',
      confirmLabel: '注销',
      cancelLabel: '取消',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      await deactivateAccount()
      await logout()
      window.location.assign('/app')
    } catch (e) {
      toast(e instanceof Error ? e.message : '注销失败')
      setBusy(false)
    }
  }

  return (
    <div className="me-app-home compact-settings">
      <section className="me-app-home__group">
        <button type="button" className="me-app-home__row" onClick={() => void togglePublic()}>
          <span className="me-app-home__row-icon"><Globe2 size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">公开账号</span>
          <span className={`compact-settings__switch${publicOn ? ' is-on' : ''}`} aria-hidden />
        </button>
        <button type="button" className="me-app-home__row" onClick={() => void toggleHideFollowStats()}>
          <span className="me-app-home__row-icon"><EyeOff size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">隐藏关注与粉丝</span>
          <span className={`compact-settings__switch${hideFollowStats ? ' is-on' : ''}`} aria-hidden />
        </button>
        <button type="button" className="me-app-home__row" onClick={() => void toggleAi()}>
          <span className="me-app-home__row-icon"><Sparkles size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">AI 自动回复</span>
          <span className={`compact-settings__switch${aiOn ? ' is-on' : ''}`} aria-hidden />
        </button>
        {user && <FeedBlacklist key={user.id} />}
      </section>

      <section className="me-app-home__group">
        <button
          type="button"
          className="me-app-home__row me-app-home__row--btn"
          onClick={() => {
            if (!key) return
            void copyText(key.key).then(() => toast('AccessKey 已复制'))
          }}
        >
          <span className="me-app-home__row-icon"><KeyRound size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">AccessKey</span>
          <span className="compact-settings__meta">{key ? '点击复制' : '生成中…'}</span>
        </button>
        <button type="button" className="me-app-home__row me-app-home__row--btn" disabled={busy} onClick={() => void reset()}>
          <span className="me-app-home__row-icon"><RefreshCw size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">重置 AccessKey</span>
        </button>
      </section>


      <section className="me-app-home__group">
        <div className="me-app-home__row compact-settings__lang-row">
          <span className="me-app-home__row-icon"><Globe2 size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">界面语言</span>
          <Select
            className="compact-settings__lang"
            arrow="right"
            align="right"
            value={locale}
            options={LOCALES.map((code) => ({ value: code, label: LOCALE_LABELS[code] }))}
            onChange={(v) => setLocale(v as typeof locale)}
            ariaLabel="界面语言"
          />
        </div>
      </section>

      <section className="me-app-home__group me-app-home__group--last">
        <button type="button" className="me-app-home__row me-app-home__row--btn compact-settings__danger" disabled={busy} onClick={() => void deactivate()}>
          <span className="me-app-home__row-icon"><Trash2 size={20} strokeWidth={1.6} /></span>
          <span className="me-app-home__row-label">注销当前账号</span>
        </button>
      </section>
      {confirmDialog}
    </div>
  )
}
