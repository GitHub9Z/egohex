'use client'

import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useLocale } from '@/context/LocaleContext'

type Props = {
  title: string
  busy: boolean
  onClose: () => void
  preview: ReactNode
  children: ReactNode
  footer: ReactNode
}

export function PetSheet({ title, busy, onClose, preview, children, footer }: Props) {
  const { m } = useLocale()
  const dismiss = useRef<HTMLButtonElement>(null)
  useBodyScrollLock(true)
  useEscapeKey(true, onClose)
  useLayoutEffect(() => {
    const trigger = document.activeElement as HTMLElement | null
    dismiss.current?.focus({ preventScroll: true })
    return () => trigger?.focus({ preventScroll: true })
  }, [])

  // The shared confirmation prompt opens in its own portal above the sheet.
  const wrapFocus = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return
    const dialog = document.querySelector('.confirm-prompt__card') ?? e.currentTarget
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:enabled, a[href], input:enabled'))
      .filter(el => !el.closest('[inert]') && el.getClientRects().length)
    const edge = e.shiftKey ? controls[0] : controls.at(-1)
    if (e.target === edge || !dialog.contains(e.target as Node)) {
      e.preventDefault()
      const destination = e.shiftKey ? controls.at(-1) : controls[0]
      destination?.focus()
    }
  }

  return createPortal(
    <div className="pet-overlay" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <div className="pet-sheet" role="dialog" aria-modal="true" aria-label={title} onKeyDown={wrapFocus}>
        {preview}
        <div className="pet-sheet__panel pet-customizer" aria-busy={busy}>
          <div className="pet-sheet__head">
            <h2>{title}</h2>
            <button ref={dismiss} type="button" aria-label={m.pixelPet.close} disabled={busy} onClick={onClose}>
              <X size={19} aria-hidden />
            </button>
          </div>
          <div className="pet-sheet__body" inert={busy}>{children}</div>
          {footer}
        </div>
      </div>
    </div>, document.body,
  )
}
