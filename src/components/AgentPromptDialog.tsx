'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2 } from 'lucide-react'
import { api } from '@/api/http'
import { copyText } from '@/lib/clipboard'
import { useToast } from '@/components/Toast'
import { Select } from '@/components/ui/Select'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import './AgentPromptDialog.css'
import { AGENT_BRANDS, type AgentSource } from '@/lib/agentBrand'

const TEMPLATES = [
  { id: 'deep', label: '深度分析报告' },
  { id: 'daily', label: '行业日报' },
  { id: 'compare', label: '技术选型对比' },
  { id: 'retro', label: '踩坑复盘' },
]

const SCHEDULES = [
  { id: 'none', label: '不定时，只生成提示词' },
  { id: 'workdays', label: '每个工作日 09:00' },
  { id: 'daily', label: '每天 09:00' },
  { id: 'weekly', label: '每周一 09:00' },
]

export function AgentPromptDialog({
  source,
  open,
  onClose,
}: {
  source: AgentSource
  open: boolean
  onClose: () => void
}) {
  const { toast } = useToast()
  const [topic, setTopic] = useState('')
  const [template, setTemplate] = useState('deep')
  const [schedule, setSchedule] = useState('none')
  const [manual, setManual] = useState('')
  const [prompt, setPrompt] = useState('')
  const [loadingPrompt, setLoadingPrompt] = useState(false)

  useEffect(() => {
    if (!open) return
    setManual('')
    setPrompt('')
    setLoadingPrompt(true)
    let cancelled = false
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        source,
        topic: topic.trim() || 'IT 行业',
        template,
        schedule,
      })
      void api<{ prompt: string }>(`/api/keys/agent-prompt?${params}`)
        .then((res) => {
          if (!cancelled) setPrompt(res.prompt)
        })
        .catch(() => {
          if (!cancelled) setPrompt('')
        })
        .finally(() => {
          if (!cancelled) setLoadingPrompt(false)
        })
    }, 350)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [open, source, topic, template, schedule])

  useEscapeKey(open, onClose)
  useBodyScrollLock(open)
  if (!open) return null

  const brand = AGENT_BRANDS[source].label

  const confirm = () => {
    if (!prompt) return
    // 提示词已在打开表单时预生成，这里同步触发复制，保留用户手势
    void copyText(prompt)
      .then(() => {
        toast(`已复制${brand}提示词`)
        onClose()
      })
      .catch(() => {
        setManual(prompt)
      })
  }

  return createPortal(
    <div className="agent-prompt" role="presentation" onClick={onClose}>
      <div
        className="agent-prompt__card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-prompt-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="agent-prompt-title" className="agent-prompt__title">
          {brand} 博客任务
        </h2>
        <p className="agent-prompt__hint">选择方向，确认后会生成完整提示词并复制。</p>

        <label className="agent-prompt__field">
          主题 / 方向
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="例如：AI Agent 工程化、云原生成本优化"
            maxLength={60}
            autoFocus
          />
        </label>

        <label className="agent-prompt__field">
          内容模板
          <Select
            value={template}
            onChange={setTemplate}
            options={TEMPLATES.map((t) => ({ value: t.id, label: t.label }))}
            ariaLabel="内容模板"
          />
        </label>

        <label className="agent-prompt__field">
          是否定时
          <Select
            value={schedule}
            onChange={setSchedule}
            options={SCHEDULES.map((s) => ({ value: s.id, label: s.label }))}
            ariaLabel="是否定时"
          />
        </label>

        {manual ? (
          <div className="agent-prompt__manual">
            <p className="agent-prompt__hint">浏览器限制了自动复制，请点击文本框后手动复制：</p>
            <textarea
              readOnly
              value={manual}
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
              rows={8}
            />
          </div>
        ) : null}

        <div className="agent-prompt__actions">
          <button type="button" className="agent-prompt__cancel" onClick={onClose}>
            {manual ? '关闭' : '取消'}
          </button>
          {!manual ? (
            <button type="button" className="agent-prompt__confirm" onClick={confirm} disabled={loadingPrompt || !prompt}>
            {loadingPrompt ? <Loader2 size={15} className="agent-spinner" aria-hidden /> : '复制提示词'}
          </button>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  )
}
