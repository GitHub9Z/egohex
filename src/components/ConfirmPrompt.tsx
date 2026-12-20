'use client'

import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import './ConfirmPrompt.css'

export type ConfirmAction = {
  label: ReactNode
  onClick: () => void
  tone?: 'primary' | 'danger' | 'ghost'
  disabled?: boolean
}

export function ConfirmPrompt({
  open,
  title,
  description,
  actions,
  cancelLabel = '取消',
  onClose,
}: {
  open: boolean
  title: ReactNode
  description?: ReactNode
  actions: ConfirmAction[]
  cancelLabel?: string
  onClose: () => void
}) {
  useEscapeKey(open, onClose)
  useBodyScrollLock(open)

  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    return () => prev?.focus?.()
  }, [open])

  if (!open) return null
  return createPortal(
    <div className="confirm-prompt" role="presentation" onClick={onClose}>
      <div
        className="confirm-prompt__card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-prompt-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-prompt-title" className="confirm-prompt__title">
          {title}
        </h2>
        {description ? <p className="confirm-prompt__desc">{description}</p> : null}
        <div className="confirm-prompt__actions">
          {actions.map((a, index) => (
            <button
              key={typeof a.label === 'string' ? a.label : index}
              type="button"
              className={`confirm-prompt__btn confirm-prompt__btn--${a.tone ?? 'ghost'}`}
              disabled={a.disabled}
              onClick={a.onClick}
            >
              {a.label}
            </button>
          ))}
          <button type="button" className="confirm-prompt__cancel" onClick={onClose}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
