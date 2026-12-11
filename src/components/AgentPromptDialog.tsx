'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2 } from 'lucide-react'
import { api } from '@/api/http'
import { copyText } from '@/lib/clipboard'
import { useToast } from '@/components/Toast'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import './AgentPromptDialog.css'
import { AGENT_BRANDS, type AgentSource } from '@/lib/agentBrand'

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
      const params = new URLSearchParams({ source })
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
  }, [open, source])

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
        <p className="agent-prompt__hint">
          不用填写表单。复制后直接发给 Agent，它会先追问主题、内容要求和是立即发布还是定时发送。
        </p>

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
