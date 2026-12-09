'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '@/context/LocaleContext'
import { api } from '@/api/http'
import './AgentSettings.css'

type Status = {
  configured: boolean
  connected: boolean
  name: string
  spaceId: string
  spaceName: string
  chunks: number
  syncedAt: string | null
}
type Space = { spaceId: string; name: string }

export function AgentSettings() {
  const { m } = useLocale()
  const s = m.profile
  const [status, setStatus] = useState<Status | null>(null)
  const [spaces, setSpaces] = useState<Space[]>([])
  const [spaceId, setSpaceId] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const loadStatus = useCallback(async () => {
    try {
      const data = await api<Status>('/api/feishu/status')
      setStatus(data)
      if (data.spaceId) setSpaceId(data.spaceId)
      if (data.connected) {
        const list = await api<{ spaces: Space[] }>('/api/feishu/spaces')
        setSpaces(list.spaces)
      }
    } catch {
      setStatus({ configured: false, connected: false, name: '', spaceId: '', spaceName: '', chunks: 0, syncedAt: null })
    }
  }, [])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  const sync = async () => {
    const space = spaces.find((x) => x.spaceId === spaceId)
    if (!space) return
    setBusy(true)
    setNotice(null)
    try {
      const data = await api<{ docs?: number; chunks?: number }>('/api/feishu/sync', {
        body: { spaceId: space.spaceId, spaceName: space.name },
      })
      setNotice(s.agentSynced(data.docs ?? 0, data.chunks ?? 0))
      await loadStatus()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : s.agentFailed)
    } finally {
      setBusy(false)
    }
  }

  const disconnect = async () => {
    if (!window.confirm(s.agentDisconnectConfirm)) return
    setBusy(true)
    try {
      await api('/api/feishu/disconnect', { method: 'DELETE' })
      setSpaces([])
      setNotice(null)
      await loadStatus()
    } finally {
      setBusy(false)
    }
  }

  if (!status) return null

  return (
    <section className="agent-settings">
      <p className="profile-hub__settings-title">{s.agentTitle}</p>
      <p className="profile-hub__settings-hint">{s.agentHint}</p>

      {!status.configured ? (
        <p className="agent-settings__notice">{s.agentUnavailable}</p>
      ) : !status.connected ? (
        <button
          type="button"
          className="s-btn s-btn--primary s-btn--sm agent-settings__connect"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            setNotice(null)
            try {
              const data = await api<{ url: string }>('/api/feishu/oauth/url')
              window.location.assign(data.url)
            } catch (e) {
              setNotice(e instanceof Error ? e.message : s.agentFailed)
            } finally {
              setBusy(false)
            }
          }}
        >
          {s.agentConnect}
        </button>
      ) : (
        <>
          <p className="agent-settings__status">{s.agentConnected(status.name)}</p>
          <div className="agent-settings__row">
            <label className="agent-settings__field">
              {s.agentSpace}
              <select value={spaceId} onChange={(e) => setSpaceId(e.target.value)}>
                <option value="">{s.agentSpacePick}</option>
                {spaces.map((sp) => (
                  <option key={sp.spaceId} value={sp.spaceId}>
                    {sp.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="agent-settings__actions">
            <button
              type="button"
              className="s-btn s-btn--primary s-btn--sm"
              disabled={busy || !spaceId}
              onClick={() => void sync()}
            >
              {busy ? s.agentSyncing : s.agentSync}
            </button>
            <button type="button" className="s-btn s-btn--quiet s-btn--sm" disabled={busy} onClick={() => void disconnect()}>
              {s.agentDisconnect}
            </button>
          </div>
          {status.chunks ? <p className="agent-settings__status">{s.agentChunks(status.chunks)}</p> : null}
        </>
      )}
      {notice ? <p className="agent-settings__notice">{notice}</p> : null}
    </section>
  )
}
