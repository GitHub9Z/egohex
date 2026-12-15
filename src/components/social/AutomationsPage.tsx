'use client'

import { useCallback, useEffect, useState } from 'react'
import { Plus, X, Zap } from 'lucide-react'
import {
  createAutomation,
  deleteAutomation,
  fetchAutomations,
  runAutomation,
  updateAutomation,
} from '@/api/automations'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { AUTOMATION_LIMITS, type AutomationFrequency, type ClientAutomationTask } from '@/types/automation'
import type { PostVisibility } from '@/types/post'
import { EmptyState } from '@/components/EmptyState'
import { Select } from '@/components/ui/Select'
import { AutomationsPageSkeleton } from '@/components/skeletons/PageSkeletons'
import { useToast } from '@/components/Toast'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { track } from '@/lib/analytics'
import { PageShell } from './PageShell'
import './AutomationsPage.css'

type FormState = {
  prompt: string
  frequency: AutomationFrequency
  time: string
  weekday: number
  visibility: PostVisibility
  tags: string[]
}

const EMPTY_FORM: FormState = {
  prompt: '',
  frequency: 'daily',
  time: '09:00',
  weekday: 1,
  visibility: 'public',
  tags: [],
}

function minutesToTime(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function AutomationsPage() {
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const { locale, m } = useLocale()
  const { toast } = useToast()
  const s = m.social.automation

  const [tasks, setTasks] = useState<ClientAutomationTask[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [tagDraft, setTagDraft] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ title: string; body: string } | null>(null)
  const previewOpen = Boolean(user && preview)
  useBodyScrollLock(previewOpen)
  useEscapeKey(previewOpen, () => setPreview(null))

  const load = useCallback(async () => {
    setError(null)
    try {
      setTasks(await fetchAutomations())
    } catch (e) {
      setError(e instanceof Error ? e.message : m.social.common.loadFailed)
    }
  }, [m.social.common.loadFailed])

  useEffect(() => {
    if (authLoading || !user) return
    void load()
  }, [authLoading, user, load])

  const openCreate = () => {
    setTagDraft('')
    setError(null)
    setEditingId(null)
    setForm(EMPTY_FORM)
    setShowForm(true)
  }

  const openEdit = (task: ClientAutomationTask) => {
    setTagDraft('')
    setEditingId(task.id)
    setForm({
      prompt: task.prompt,
      frequency: task.frequency,
      time: minutesToTime(task.timeMinutes),
      weekday: task.weekday ?? 1,
      visibility: task.visibility,
      tags: task.tags.map((t) => t.tag),
    })
    setShowForm(true)
    setError(null)
  }

  const closeForm = () => {
    setTagDraft('')
    setShowForm(false)
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  const submit = async () => {
    setBusy('save')
    setError(null)
    const draft = {
      prompt: form.prompt.trim(),
      frequency: form.frequency,
      time: form.time,
      weekday: form.frequency === 'weekly' ? form.weekday : undefined,
      visibility: form.visibility,
      useNews: true,
      tags: form.tags.map((tag) => ({ category: 'skill' as const, tag })),
    }
    try {
      if (editingId) {
        await updateAutomation(editingId, draft)
        track('automation.update')
        toast(s.updated)
      } else {
        await createAutomation({ ...draft, enabled: true })
        track('automation.create')
        toast(s.created)
      }
      closeForm()
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : s.failed)
    } finally {
      setBusy(null)
    }
  }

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
    if (!window.confirm(s.deleteConfirm)) return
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
    const t = minutesToTime(task.timeMinutes)
    return task.frequency === 'daily'
      ? `${s.daily} ${t}`
      : `${s.weekly} ${s.weekdays[task.weekday ?? 0]} ${t}`
  }

  const formatWhen = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Shanghai',
    })

  const addTag = () => {
    const t = tagDraft.trim().slice(0, 12)
    if (!t || form.tags.includes(t) || form.tags.length >= AUTOMATION_LIMITS.tags) return
    setForm({ ...form, tags: [...form.tags, t] })
    setTagDraft('')
  }

  if (!authLoading && !user) {
    return (
      <PageShell title={s.title}>
        <EmptyState inCard description={m.social.common.signInRequired}>
          <button type="button" className="s-btn s-btn--primary" onClick={() => requestSignIn()}>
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
        !user || (tasks && tasks.length >= AUTOMATION_LIMITS.tasksPerUser) ? undefined : (
          <button
            type="button"
            className="s-btn s-btn--primary s-btn--sm automations__toggle"
            aria-label={showForm ? s.cancel : s.create}
            aria-expanded={showForm}
            disabled={busy === 'save'}
            onClick={() => (showForm ? closeForm() : openCreate())}
          >
            {showForm ? <X size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
            <span>{showForm ? s.cancel : s.create}</span>
          </button>
        )
      }
    >
      {error && (
        <p className="s-error" role="alert">
          {error}{' '}
          {!tasks && <button type="button" className="s-btn s-btn--ghost" onClick={() => void load()}>{m.social.common.retry}</button>}
        </p>
      )}

      {showForm ? (
        <section className="s-card automations__form">
          <label className="s-field">
            {s.prompt}
            <textarea
              rows={5}
              maxLength={AUTOMATION_LIMITS.prompt}
              value={form.prompt}
              placeholder={s.promptPlaceholder}
              onChange={(e) => setForm({ ...form, prompt: e.target.value })}
            />
            <span className="s-field__hint">{s.promptHint}</span>
          </label>

          <div className="s-row">
            <label className="s-field">
              {s.frequency}
              <Select
                value={form.frequency}
                options={[
                  { value: 'daily', label: s.daily },
                  { value: 'weekly', label: s.weekly },
                ]}
                onChange={(v) => setForm({ ...form, frequency: v as AutomationFrequency })}
                ariaLabel={s.frequency}
              />
            </label>
            {form.frequency === 'weekly' ? (
              <label className="s-field">
                {s.weekday}
                <Select
                  value={String(form.weekday)}
                  options={s.weekdays.map((w, i) => ({ value: String(i), label: w }))}
                  onChange={(v) => setForm({ ...form, weekday: Number(v) })}
                  ariaLabel={s.weekday}
                />
              </label>
            ) : null}
            <label className="s-field">
              {s.time}
              <input
                type="time"
                value={form.time}
                onChange={(e) => setForm({ ...form, time: e.target.value || '09:00' })}
              />
            </label>
          </div>

          <div className="s-field">
            {s.visibility}
            <div className="s-segment" role="radiogroup">
              {(['public', 'friends'] as PostVisibility[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={form.visibility === v}
                  className={`s-chip${form.visibility === v ? ' is-active' : ''}`}
                  onClick={() => setForm({ ...form, visibility: v })}
                >
                  {m.social.visibility[v]}
                </button>
              ))}
            </div>
          </div>

          <div className="s-field">
            {s.tags}
            <div className="tag-input">
              {form.tags.map((t) => (
                <span key={t} className="tag-input__chip">
                  #{t}
                  <button
                    type="button"
                    aria-label={m.social.composer.removeTag}
                    onClick={() => setForm({ ...form, tags: form.tags.filter((x) => x !== t) })}
                  >
                    ×
                  </button>
                </span>
              ))}
              <input
                value={tagDraft}
                placeholder={form.tags.length < AUTOMATION_LIMITS.tags ? s.tagsPlaceholder : ''}
                disabled={form.tags.length >= AUTOMATION_LIMITS.tags}
                onChange={(e) => setTagDraft(e.target.value)}
                onBlur={addTag}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    addTag()
                  }
                }}
              />
            </div>
          </div>

          <div className="s-row automations__form-actions">
            <button
              type="button"
              className="s-btn s-btn--primary"
              disabled={busy === 'save' || form.prompt.trim().length < 10}
              onClick={() => void submit()}
            >
              {busy === 'save' ? s.saving : s.save}
            </button>
            <button type="button" className="s-btn s-btn--ghost" disabled={busy === 'save'} onClick={closeForm}>
              {s.cancel}
            </button>
          </div>
        </section>
      ) : null}

      {tasks && !tasks.length && !showForm ? <EmptyState inCard description={s.empty} /> : null}
      {tasks === null && !error ? <AutomationsPageSkeleton /> : null}

      <div className="automations__list">
        {tasks?.map((task) => (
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
              <button type="button" className="s-btn s-btn--quiet s-btn--sm" disabled={busy === task.id} onClick={() => void toggle(task)}>
                {task.enabled ? s.pause : s.enabled}
              </button>
            </header>
            <p className="automations__prompt">{task.prompt}</p>
            <p className="s-muted automations__meta">
              {task.ranToday ? s.ranToday : task.nextRunAt ? s.nextRun(formatWhen(task.nextRunAt)) : null}
              {task.lastError ? ` · ${s.lastError(task.lastError)}` : null}
            </p>
            <footer className="automations__actions">
              <button type="button" className="s-btn s-btn--ghost s-btn--sm" disabled={busy === task.id} onClick={() => void run(task, 'preview')}>
                {busy === task.id ? s.previewing : s.preview}
              </button>
              <button type="button" className="s-btn s-btn--dark s-btn--sm" disabled={busy === task.id || task.ranToday} onClick={() => void run(task, 'publish')}>
                {s.publishNow}
              </button>
              <span className="automations__spacer" />
              <button type="button" className="s-btn s-btn--quiet s-btn--sm" disabled={busy === task.id} onClick={() => openEdit(task)}>
                {s.edit}
              </button>
              <button type="button" className="s-btn s-btn--quiet s-btn--sm" disabled={busy === task.id} onClick={() => void remove(task)}>
                {s.delete}
              </button>
            </footer>
          </article>
        ))}
      </div>

      {preview ? (
        <div className="sheet-backdrop" onClick={() => setPreview(null)}>
          <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="sheet__head">
              <span>{s.previewTitle}</span>
              <button type="button" className="page-shell__back" aria-label={m.social.common.cancel} onClick={() => setPreview(null)}>
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="sheet__body" style={{ padding: '1rem' }}>
              <h3 style={{ marginTop: 0 }}>{preview.title}</h3>
              <p className="post-card__body" style={{ margin: 0 }}>{preview.body}</p>
            </div>
          </div>
        </div>
      ) : null}
    </PageShell>
  )
}
