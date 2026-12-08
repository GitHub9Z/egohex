'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '@/context/LocaleContext'
import './AgentSettings.css'

type ConfigState = { configured: boolean; enabled: boolean; botId: string }

export function AgentSettings() {
  const { m } = useLocale()
  const s = m.profile
  const [state, setState] = useState<ConfigState | null>(null)
  const [botId, setBotId] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/agent/config')
      if (!res.ok) return
      const data = (await res.json()) as ConfigState
      setState(data)
      setBotId(data.botId)
      setEnabled(data.enabled || !data.configured)
    } catch {
      setState(null)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/agent/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ botId: botId.trim(), apiKey: apiKey.trim() || undefined, enabled }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error || '保存失败')
      setApiKey('')
      setNotice(s.agentSaved)
      await load()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : s.agentFailed)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(s.agentDisconnectConfirm)) return
    setBusy(true)
    try {
      await fetch('/api/agent/config', { method: 'DELETE' })
      setBotId('')
      setApiKey('')
      await load()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="agent-settings">
      <p className="profile-hub__settings-title">{s.agentTitle}</p>
      <p className="profile-hub__settings-hint">{s.agentHint}</p>
      <div className="agent-settings__row">
        <label className="agent-settings__field">
          {s.agentBotId}
          <input value={botId} onChange={(e) => setBotId(e.target.value)} placeholder="7xxxxxxxxxxxx" />
        </label>
        <label className="agent-settings__field">
          {s.agentApiKey}
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={state?.configured ? '••••••••（留空则不修改）' : 'pat_...'}
            autoComplete="off"
          />
        </label>
      </div>
      <label className="agent-settings__toggle">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        {s.agentEnable}
      </label>
      <div className="agent-settings__actions">
        <button type="button" className="s-btn s-btn--primary s-btn--sm" disabled={busy} onClick={() => void save()}>
          {busy ? s.agentSaving : s.agentSave}
        </button>
        {state?.configured ? (
          <button type="button" className="s-btn s-btn--quiet s-btn--sm" disabled={busy} onClick={() => void remove()}>
            {s.agentDisconnect}
          </button>
        ) : null}
      </div>
      {state?.configured && state.enabled ? <p className="agent-settings__status">{s.agentRunning}</p> : null}
      {notice ? <p className="agent-settings__notice">{notice}</p> : null}
    </section>
  )
}
