'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { Loader2 } from 'lucide-react'
import './RepostDialog.css'

export function RepostDialog({
  open,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean
  busy: boolean
  onClose: () => void
  onConfirm: (text: string) => void
}) {
  const [text, setText] = useState('')
  useBodyScrollLock(open)
  useEscapeKey(open, () => { if (!busy) onClose() })
  if (!open) return null
  return createPortal(
    <div className="repost-dialog" role="presentation" onClick={() => !busy && onClose()}>
      <div className="repost-dialog__card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>转发博客</h2>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={140}
          rows={3}
          placeholder="说点什么…（可选）"
          autoFocus
        />
        <div className="repost-dialog__actions">
          <button type="button" onClick={onClose} disabled={busy}>取消</button>
          <button type="button" className="is-primary" disabled={busy} onClick={() => onConfirm(text)}>
            {busy ? <Loader2 size={15} className="agent-spinner" /> : '转发'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
