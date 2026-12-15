'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '@/context/LocaleContext'
import {
  fetchVibeConfig,
  fetchVibeRuns,
  readVibeGateToken,
  submitVibePrompt,
  writeVibeGateToken,
  type VibeRun,
} from '@/lib/vibeClient'
import { AppBrand } from './AppBrand'
import { BackButton } from '@/components/BackButton'
import { SkeletonLines } from '@/components/ui/Skeleton'
import './VibeCodingPanel.css'

export function VibeCodingPanel() {
  const router = useRouter()
  const { m } = useLocale()
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [gate, setGate] = useState('')
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [runs, setRuns] = useState<VibeRun[]>([])

  const loadRuns = useCallback(async () => {
    if (!readVibeGateToken()) return
    const list = await fetchVibeRuns()
    setRuns(list)
  }, [])

  useEffect(() => {
    setGate(readVibeGateToken())
    void fetchVibeConfig().then((c) => setEnabled(c.enabled))
  }, [])

  useEffect(() => {
    if (!enabled || !readVibeGateToken()) return
    void loadRuns()
    const t = window.setInterval(() => void loadRuns(), 8000)
    return () => window.clearInterval(t)
  }, [enabled, gate, loadRuns])

  const saveGate = () => {
    writeVibeGateToken(gate)
    setMessage(m.vibe.gateSaved)
    void loadRuns()
  }

  const onSubmit = async () => {
    setError(null)
    setMessage(null)
    if (!prompt.trim()) {
      setError(m.vibe.promptRequired)
      return
    }
    setBusy(true)
    try {
      const res = await submitVibePrompt(prompt.trim())
      if (!res.ok) {
        setError(res.error ?? m.vibe.submitFailed)
        return
      }
      setMessage(m.vibe.submitOk)
      setPrompt('')
      await loadRuns()
    } finally {
      setBusy(false)
    }
  }

  if (enabled === null) {
    return (
      <div className="vibe-page" aria-busy="true" aria-label={m.vibe.loading}>
        <header className="vibe-top">
          <SkeletonLines lines={1} />
        </header>
        <SkeletonLines lines={4} />
      </div>
    )
  }

  if (!enabled) {
    return (
      <div className="vibe-page">
        <header className="vibe-top">
          <AppBrand />
          <BackButton onClick={() => router.push('/app')} label={m.vibe.backHome} />
        </header>
        <p className="vibe-muted">{m.vibe.disabled}</p>
      </div>
    )
  }

  return (
    <div className="vibe-page">
      <header className="vibe-top">
        <AppBrand />
        <BackButton onClick={() => router.push('/app')} label={m.vibe.backHome} />
      </header>

      <h1 className="vibe-title">{m.vibe.title}</h1>
      <p className="vibe-lead">{m.vibe.lead}</p>

      <section className="vibe-card" aria-labelledby="vibe-gate-label">
        <h2 id="vibe-gate-label" className="vibe-card__title">
          {m.vibe.gateTitle}
        </h2>
        <p className="vibe-card__hint">{m.vibe.gateHint}</p>
        <input
          type="password"
          className="vibe-input"
          autoComplete="off"
          value={gate}
          onChange={(e) => setGate(e.target.value)}
          placeholder={m.vibe.gatePlaceholder}
        />
        <button type="button" className="vibe-btn vibe-btn--ghost" onClick={saveGate}>
          {m.vibe.gateSave}
        </button>
      </section>

      <section className="vibe-card" aria-labelledby="vibe-prompt-label">
        <h2 id="vibe-prompt-label" className="vibe-card__title">
          {m.vibe.promptTitle}
        </h2>
        <textarea
          className="vibe-textarea"
          rows={6}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={m.vibe.promptPlaceholder}
          disabled={busy}
        />
        <button type="button" className="vibe-btn vibe-btn--primary" disabled={busy} onClick={() => void onSubmit()}>
          {busy ? m.vibe.submitting : m.vibe.submit}
        </button>
        {message ? (
          <p className="vibe-feedback vibe-feedback--ok" role="status">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="vibe-feedback vibe-feedback--err" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      <section className="vibe-card" aria-labelledby="vibe-runs-label">
        <h2 id="vibe-runs-label" className="vibe-card__title">
          {m.vibe.runsTitle}
        </h2>
        <p className="vibe-card__hint">{m.vibe.runsHint}</p>
        {runs.length === 0 ? (
          <p className="vibe-muted">{m.vibe.runsEmpty}</p>
        ) : (
          <ul className="vibe-runs">
            {runs.map((run) => (
              <li key={run.id}>
                <a href={run.htmlUrl} target="_blank" rel="noopener noreferrer" className="vibe-run">
                  <span className="vibe-run__status" data-state={run.conclusion ?? run.status}>
                    {run.conclusion ?? run.status}
                  </span>
                  <span className="vibe-run__time">{new Date(run.createdAt).toLocaleString()}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}