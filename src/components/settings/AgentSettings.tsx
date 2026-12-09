'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '@/context/LocaleContext'
import { api } from '@/api/http'
import './AgentSettings.css'

export function AgentSettings() {
  const { m } = useLocale()
  const s = m.profile
  const [enabled, setEnabled] = useState(false)
  const [discoverable, setDiscoverable] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [data, vis] = await Promise.all([
        api<{ enabled: boolean }>('/api/agent/blog'),
        api<{ discoverable: boolean }>('/api/profile/discoverable'),
      ])
      setEnabled(data.enabled)
      setDiscoverable(vis.discoverable)
    } catch {
      setEnabled(false)
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    setBusy(true)
    setNotice(null)
    try {
      await Promise.all([
        api('/api/agent/blog', { method: 'PUT', body: { enabled } }),
        api('/api/profile/discoverable', { method: 'PUT', body: { discoverable } }),
      ])
      setNotice(s.agentBlogSaved)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : s.agentFailed)
    } finally {
      setBusy(false)
    }
  }

  if (!loaded) return null

  return (
    <section className="agent-settings">
      <p className="profile-hub__settings-title">{s.agentBlogTitle}</p>
      <p className="profile-hub__settings-hint">{s.agentBlogHint}</p>
      <label className="agent-settings__toggle">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        {s.agentBlogEnable}
      </label>
      <p className="profile-hub__settings-title" style={{ marginTop: '0.9rem' }}>{s.discoverTitle}</p>
      <p className="profile-hub__settings-hint">{s.discoverHint}</p>
      <label className="agent-settings__toggle">
        <input type="checkbox" checked={discoverable} onChange={(e) => setDiscoverable(e.target.checked)} />
        {s.discoverEnable}
      </label>
      <div className="agent-settings__actions">
        <button type="button" className="s-btn s-btn--primary s-btn--sm" disabled={busy} onClick={() => void save()}>
          {busy ? s.agentSaving : s.agentSave}
        </button>
      </div>
      {notice ? <p className="agent-settings__notice">{notice}</p> : null}
    </section>
  )
}
