'use client'

import { Loader2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '@/api/http'
import { createAutomation, updateAutomation } from '@/api/automations'
import { EgohexLogo } from '@/components/EgohexLogo'
import { WorkBuddyLogo } from '@/components/WorkBuddyLogo'
import { useToast } from '@/components/Toast'
import { useLocale } from '@/context/LocaleContext'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { AGENT_BRANDS, AGENT_SOURCES, taskAgentLabel, type TaskAgent } from '@/lib/agentBrand'
import { copyText } from '@/lib/clipboard'
import { track } from '@/lib/analytics'
import { AUTOMATION_LIMITS, type ClientAutomationTask } from '@/types/automation'
import type { PostVisibility } from '@/types/post'
import './AutomationTaskDialog.css'

type Schedule = 'once' | 'daily' | 'weekly'

const AGENTS: TaskAgent[] = ['EGOHEX', ...AGENT_SOURCES]
/** 周一在前，值仍按 0=周日 存储 */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]
const TASK_SLOT = '{{TASK}}'

export function AgentIcon({ agent, size = 20 }: { agent: TaskAgent; size?: number }) {
  if (agent === 'EGOHEX') return <EgohexLogo size={size} />
  if (agent === 'WORKBUDDY') return <WorkBuddyLogo size={size} />
  return <img src={AGENT_BRANDS[agent].icon} alt="" width={size} height={size} className="task-dialog__agent-img" />
}

function minutesToTime(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** 只在打开时挂载，表单初始值取自 props */
type Props = {
  onClose: () => void
  initialAgent?: TaskAgent
  /** 编辑已有的 EgoHex 任务；此时不能切换执行者 */
  editing?: ClientAutomationTask | null
  /** 任务记录保存成功 */
  onSaved?: () => void
}

export function AutomationTaskDialog({ onClose, initialAgent = 'EGOHEX', editing, onSaved }: Props) {
  const { m } = useLocale()
  const s = m.social.automation
  const { toast } = useToast()
  const [agent, setAgent] = useState<TaskAgent>(editing?.agent ?? (editing ? 'EGOHEX' : initialAgent))
  const [prompt, setPrompt] = useState(editing?.prompt ?? '')
  const [pickedSchedule, setSchedule] = useState<Schedule>(editing?.frequency ?? 'daily')
  const [time, setTime] = useState(editing ? minutesToTime(editing.timeMinutes) : '09:00')
  const [weekday, setWeekday] = useState(editing?.weekday ?? 1)
  const [visibility, setVisibility] = useState<PostVisibility>(editing?.visibility ?? 'public')
  const [template, setTemplate] = useState<Record<string, string>>({})
  const [manual, setManual] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const external = agent !== 'EGOHEX'
  // EgoHex 任务只支持定时，切回 EgoHex 时「立即」退回每天
  const schedule: Schedule = !external && pickedSchedule === 'once' ? 'daily' : pickedSchedule
  const templateKey = external ? agent : ''
  const loadingTemplate = external && template[templateKey] === undefined

  // 复制必须在点击手势里同步发生，所以选中外部 Agent 时就预取带 AccessKey 的模板
  useEffect(() => {
    if (!external || template[agent] !== undefined) return
    let cancelled = false
    void api<{ prompt: string }>(`/api/keys/agent-prompt?source=${agent}&mode=task`)
      .then((res) => {
        if (!cancelled) setTemplate((prev) => ({ ...prev, [agent]: res.prompt }))
      })
      .catch(() => {
        if (!cancelled) setTemplate((prev) => ({ ...prev, [agent]: '' }))
      })
    return () => {
      cancelled = true
    }
  }, [external, agent, template])

  const dismiss = () => {
    if (busy) return
    if (manual) onSaved?.()
    onClose()
  }
  useEscapeKey(true, dismiss)
  useBodyScrollLock(true)

  const weekdayName = s.weekdays[weekday] ?? ''
  const scheduleText =
    schedule === 'once'
      ? '立即发布一次'
      : schedule === 'daily'
        ? `每天 ${time}（北京时间）`
        : `每${weekdayName} ${time}（北京时间）`

  const taskBrief = () => `【本次任务】
写作要求：
${prompt.trim()}

发布时间：${scheduleText}${schedule === 'once' ? '' : '。请用你自己的定时任务能力按这个时间重复执行，每次写一篇新的'}
可见范围：发布时 visibility 使用 "${visibility}"${visibility === 'friends' ? '（仅好友可见）' : '（公开）'}

要求已经确认，不需要再追问，直接按上面的要求写作并调用发布接口；只有缺少写出可靠内容所必需的事实时，才简短追问一次。`

  const submitEgohex = async () => {
    setBusy(true)
    setError(null)
    const draft = {
      prompt: prompt.trim(),
      frequency: schedule === 'weekly' ? ('weekly' as const) : ('daily' as const),
      time,
      weekday: schedule === 'weekly' ? weekday : undefined,
      visibility,
      useNews: true,
      // 新建不再收集标签；编辑时保留原标签以免误清空
      tags: editing?.tags ?? [],
    }
    try {
      if (editing) {
        await updateAutomation(editing.id, draft)
        track('automation.update')
        toast(s.updated)
      } else {
        await createAutomation({ ...draft, enabled: true })
        track('automation.create')
        toast(s.created)
      }
      onSaved?.()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : s.failed)
    } finally {
      setBusy(false)
    }
  }

  const copyExternal = async () => {
    const base = template[templateKey]
    if (!base || !external || busy) return
    setBusy(true)
    setError(null)
    const text = base.replace(TASK_SLOT, () => taskBrief())
    const copied = copyText(text).then(
      () => true,
      () => false,
    )
    try {
      if (!editing) {
        await createAutomation({
          agent,
          prompt: prompt.trim(),
          frequency: schedule,
          time,
          weekday: schedule === 'weekly' ? weekday : undefined,
          visibility,
          useNews: false,
          tags: [],
          enabled: false,
        })
        track('automation.create', { agent })
      }
      if (!(await copied)) {
        setManual(text)
        return
      }
      track('automation.copy_prompt', { agent })
      toast(s.copied(taskAgentLabel(agent)))
      onSaved?.()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : s.failed)
    } finally {
      setBusy(false)
    }
  }

  const canSubmit = prompt.trim().length >= 10 && !busy && (!external || Boolean(template[templateKey]))
  const schedules: Schedule[] = external ? ['once', 'daily', 'weekly'] : ['daily', 'weekly']

  return createPortal(
    <div className="task-dialog" role="presentation" onClick={dismiss}>
      <div
        className="task-dialog__card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="task-dialog__head">
          <h2 id="task-dialog-title">
            {editing?.agent ? taskAgentLabel(editing.agent) : editing ? s.editTitle : s.create}
          </h2>
          <button type="button" className="task-dialog__close" onClick={dismiss} aria-label={s.close}>
            <X size={18} aria-hidden />
          </button>
        </header>

        {manual ? (
          <div className="task-dialog__body">
            <p className="task-dialog__hint">{s.manualCopy}</p>
            <textarea
              className="task-dialog__manual"
              readOnly
              value={manual}
              rows={10}
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
            />
          </div>
        ) : (
          <div className="task-dialog__body" inert={busy || !!editing?.agent}>
            {editing ? null : (
              <div className="task-dialog__field">
                <span className="task-dialog__label">{s.agent}</span>
                <div className="task-dialog__agents" role="radiogroup" aria-label={s.agent}>
                  {AGENTS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      role="radio"
                      aria-checked={agent === a}
                      className={`task-dialog__agent${agent === a ? ' is-active' : ''}`}
                      ref={
                        agent === a ? (el) => el?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) : undefined
                      }
                      onClick={() => setAgent(a)}
                    >
                      <AgentIcon agent={a} size={18} />
                      {taskAgentLabel(a)}
                      {a === 'EGOHEX' ? <span className="task-dialog__free">{s.freeTag}</span> : null}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="task-dialog__field">
              <span className="task-dialog__label">{s.prompt}</span>
              <textarea
                rows={4}
                maxLength={AUTOMATION_LIMITS.prompt}
                value={prompt}
                placeholder={s.promptPlaceholder}
                onChange={(e) => setPrompt(e.target.value)}
              />
            </label>

            <div className="task-dialog__field">
              <span className="task-dialog__label">{s.schedule}</span>
              <div className="task-dialog__row">
                <div className="task-dialog__segment" role="radiogroup" aria-label={s.schedule}>
                  {schedules.map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={schedule === v}
                      className={schedule === v ? 'is-active' : ''}
                      onClick={() => setSchedule(v)}
                    >
                      {v === 'once' ? s.once : v === 'daily' ? s.daily : s.weekly}
                    </button>
                  ))}
                </div>
                {schedule === 'once' ? null : (
                  <input
                    type="time"
                    className="task-dialog__time"
                    value={time}
                    aria-label={s.time}
                    onChange={(e) => setTime(e.target.value || '09:00')}
                  />
                )}
              </div>
              {schedule === 'weekly' ? (
                <div className="task-dialog__weekdays" role="radiogroup" aria-label={s.weekday}>
                  {WEEK_ORDER.map((d) => (
                    <button
                      key={d}
                      type="button"
                      role="radio"
                      aria-checked={weekday === d}
                      className={weekday === d ? 'is-active' : ''}
                      onClick={() => setWeekday(d)}
                    >
                      {s.weekdays[d]?.replace('周', '')}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="task-dialog__field">
              <span className="task-dialog__label">{s.visibility}</span>
              <div className="task-dialog__segment" role="radiogroup" aria-label={s.visibility}>
                {(['public', 'friends'] as PostVisibility[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={visibility === v}
                    className={visibility === v ? 'is-active' : ''}
                    onClick={() => setVisibility(v)}
                  >
                    {m.social.visibility[v]}
                  </button>
                ))}
              </div>
            </div>

            <p className="task-dialog__hint">{external ? s.externalHint(taskAgentLabel(agent)) : s.egohexHint}</p>
            {external && template[agent] === '' && (
              <p className="task-dialog__error" role="alert">
                {s.copyFailed}
              </p>
            )}
            {error ? (
              <p className="task-dialog__error" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        )}

        <footer className="task-dialog__actions">
          {manual ? (
            <button type="button" className="task-dialog__confirm" onClick={dismiss}>
              {s.close}
            </button>
          ) : (
            <button
              type="button"
              className="task-dialog__confirm"
              disabled={!canSubmit}
              onClick={() => (external ? copyExternal() : void submitEgohex())}
            >
              {busy || loadingTemplate ? <Loader2 size={16} className="task-dialog__spin" aria-hidden /> : null}
              {external ? (editing ? s.copyAgain : s.copyPrompt) : editing ? s.save : s.createTask}
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  )
}
