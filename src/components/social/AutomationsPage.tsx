'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { taskAgentLabel } from '@/lib/agentBrand'
import { Plus, X, Zap } from 'lucide-react'
import { deleteAutomation, fetchAutomations, runAutomation, updateAutomation } from '@/api/automations'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import type { AutomationPreview, ClientAutomationTask } from '@/types/automation'
import { EmptyState } from '@/components/EmptyState'
import { AutomationsPageSkeleton } from '@/components/skeletons/PageSkeletons'
import { useToast } from '@/components/Toast'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { track } from '@/lib/analytics'
import { RichText } from '@/components/RichText'
import { AutomationTaskDialog, AgentIcon } from './AutomationTaskDialog'
import { PageShell } from './PageShell'
import { useConfirm } from '@/hooks/useConfirm'
import './AutomationsPage.css'

function minutesToTime(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function AutomationsPage({ fromGame = false }: { fromGame?: boolean }) {
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const { locale, m } = useLocale()
  const router = useRouter()
  const { toast } = useToast()
  const s = m.social.automation

  const [tasks, setTasks] = useState<ClientAutomationTask[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ editing: ClientAutomationTask | null } | null>(
    fromGame ? { editing: null } : null,
  )
  const [busy, setBusy] = useState<string | null>(null)
  const [preview, setPreview] = useState<AutomationPreview | null>(null)
  const { ask, dialog: confirmDialog } = useConfirm()
  const previewOpen = Boolean(user && preview)
  useBodyScrollLock(previewOpen)
  useEscapeKey(previewOpen, () => setPreview(null))

  const load = useCallback(async () => {
    try {
      const rows = await fetchAutomations()
      setTasks(rows)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : m.social.common.loadFailed)
    }
  }, [m.social.common.loadFailed])

  useEffect(() => {
    if (authLoading || !user) return
    void load()
  }, [authLoading, user, load])

  const toggle = async (task: ClientAutomationTask) => {
    setBusy(task.id)
    try {
      await updateAutomation(task.id, { enabled: !task.enabled })
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : s.failed)
    } finally {
      setBusy(null)
    }
  }

  const remove = async (task: ClientAutomationTask) => {
    const ok = await ask({
      title: task.agent ? s.removeRecord : s.delete,
      description: task.agent ? s.removeRecordHint : s.deleteConfirm,
      confirmLabel: task.agent ? s.removeRecord : s.delete,
      cancelLabel: m.social.common.cancel,
      tone: 'danger',
    })
    if (!ok) return
    setBusy(task.id)
    try {
      await deleteAutomation(task.id)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : s.failed)
    } finally {
      setBusy(null)
    }
  }

  const run = async (task: ClientAutomationTask, mode: 'preview' | 'publish') => {
    setBusy(task.id)
    setError(null)
    try {
      track('automation.run', { mode })
      const res = await runAutomation(task.id, mode)
      if (mode === 'preview') {
        if ('preview' in res && res.preview) setPreview(res.preview)
      } else {
        toast(s.ranToday)
        await load()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : s.failed)
    } finally {
      setBusy(null)
    }
  }

  const schedule = (task: ClientAutomationTask) => {
    if (task.frequency === 'once') return s.once
    const t = minutesToTime(task.timeMinutes)
    return task.frequency === 'daily' ? `${s.daily} ${t}` : `${s.weekly} ${s.weekdays[task.weekday ?? 0]} ${t}`
  }

  const formatWhen = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Shanghai',
    })

  if (!authLoading && !user) {
    return (
      <PageShell title={s.title}>
        <EmptyState inCard description={m.social.common.signInRequired}>
          <button type="button" className="s-btn s-btn--primary" onClick={() => requestSignIn({ deferWelcome: true })}>
            {m.social.common.signIn}
          </button>
        </EmptyState>
      </PageShell>
    )
  }

  return (
    <PageShell
      title={s.title}
      actions={
        user ? (
          <button
            type="button"
            className="page-shell__icon-btn"
            aria-label={s.create}
            onClick={() => setDialog({ editing: null })}
          >
            <Plus size={22} strokeWidth={2} aria-hidden />
          </button>
        ) : undefined
      }
    >
      {error && (
        <p className="s-error" role="alert">
          {error}{' '}
          {!tasks && (
            <button type="button" className="s-btn s-btn--ghost" onClick={() => void load()}>
              {m.social.common.retry}
            </button>
          )}
        </p>
      )}

      {tasks && !tasks.length ? (
        <EmptyState inCard description={s.empty}>
          <button type="button" className="s-btn s-btn--primary" onClick={() => setDialog({ editing: null })}>
            {s.create}
          </button>
        </EmptyState>
      ) : null}
      {tasks === null && !error ? <AutomationsPageSkeleton /> : null}

      <div className="automations__list">
        {tasks?.map((task) =>
          task.kind === 'external' && task.agent ? (
            <article key={task.id} className="s-card automations__item" data-executor={task.agent}>
              <header className="automations__head">
                <AgentIcon agent={task.agent} size={17} />
                <strong>{taskAgentLabel(task.agent)}</strong>
                <span className="s-muted">{schedule(task)}</span>
              </header>
              <p className="automations__prompt">{task.prompt}</p>
              <p className="s-muted automations__meta">
                {m.social.visibility[task.visibility]} · {s.externalRecord(taskAgentLabel(task.agent))}
              </p>
              <footer className="automations__actions">
                <button
                  type="button"
                  className="s-btn s-btn--ghost s-btn--sm"
                  onClick={() => setDialog({ editing: task })}
                >
                  {s.copyAgain}
                </button>
                <span className="automations__spacer" />
                <button
                  type="button"
                  className="s-btn s-btn--quiet s-btn--sm"
                  disabled={busy === task.id}
                  onClick={() => void remove(task)}
                >
                  {s.removeRecord}
                </button>
              </footer>
            </article>
          ) : (
            <article key={task.id} className="s-card automations__item">
              <header className="automations__head">
                <Zap size={15} aria-hidden />
                <strong>{schedule(task)}</strong>
                {task.enabled ? (
                  <span className="automations__on">{s.activeTag}</span>
                ) : (
                  <span className="automations__off">{s.disabledTag}</span>
                )}
                <span className="automations__spacer" />
                <button
                  type="button"
                  className="s-btn s-btn--quiet s-btn--sm"
                  disabled={busy === task.id}
                  onClick={() => void toggle(task)}
                >
                  {task.enabled ? s.pause : s.enabled}
                </button>
              </header>
              <p className="automations__prompt">{task.prompt}</p>
              <p className="s-muted automations__meta">
                {task.ranToday ? s.ranToday : task.nextRunAt ? s.nextRun(formatWhen(task.nextRunAt)) : null}
                {task.lastError ? ` · ${s.lastError(task.lastError)}` : null}
              </p>
              <footer className="automations__actions">
                <button
                  type="button"
                  className="s-btn s-btn--ghost s-btn--sm"
                  disabled={busy === task.id}
                  onClick={() => void run(task, 'preview')}
                >
                  {busy === task.id ? s.previewing : s.preview}
                </button>
                <button
                  type="button"
                  className="s-btn s-btn--dark s-btn--sm"
                  disabled={busy === task.id || task.ranToday}
                  onClick={() => void run(task, 'publish')}
                >
                  {s.publishNow}
                </button>
                <span className="automations__spacer" />
                <button
                  type="button"
                  className="s-btn s-btn--quiet s-btn--sm"
                  disabled={busy === task.id}
                  onClick={() => setDialog({ editing: task })}
                >
                  {s.edit}
                </button>
                <button
                  type="button"
                  className="s-btn s-btn--quiet s-btn--sm"
                  disabled={busy === task.id}
                  onClick={() => void remove(task)}
                >
                  {s.delete}
                </button>
              </footer>
            </article>
          ),
        )}
      </div>

      {user && dialog ? (
        <AutomationTaskDialog
          editing={dialog.editing}
          onClose={() => setDialog(null)}
          onSaved={() => {
            if (fromGame) router.replace('/me/pet?tab=tasks')
            else void load()
          }}
        />
      ) : null}

      {preview ? (
        <div className="sheet-backdrop" onClick={() => setPreview(null)}>
          <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="sheet__head">
              <span>{s.previewTitle}</span>
              <button
                type="button"
                className="page-shell__back"
                aria-label={m.social.common.cancel}
                onClick={() => setPreview(null)}
              >
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="sheet__body" style={{ padding: '1rem' }}>
              <div className="post-card">
                <RichText
                  className="post-card__body"
                  text={preview.body}
                  linkCards={preview.linkCards}
                  format="markdown"
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {confirmDialog}
    </PageShell>
  )
}
