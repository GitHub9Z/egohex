'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ECoinDisplay } from '@/components/ECoinDisplay'
import { H5StackBack } from '@/components/H5StackBack'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useH5Stack } from '@/hooks/useH5Stack'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { useLocale } from '@/context/LocaleContext'
import type { Locale } from '@/i18n'
import './EcoinSpendConfirm.css'

export type EcoinSpendConfirmProps = {
  open: boolean
  title: string
  lead: string
  amount: number
  balance?: number
  locale: Locale
  cancelLabel: string
  confirmLabel: string
  confirmingLabel: string
  amountLabel: string
  balanceLabel: string
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function EcoinSpendConfirm({
  open,
  title,
  lead,
  amount,
  balance,
  locale,
  cancelLabel,
  confirmLabel,
  confirmingLabel,
  amountLabel,
  balanceLabel,
  busy = false,
  onCancel,
  onConfirm,
}: EcoinSpendConfirmProps) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useBodyScrollLock(open)
  const h5Stack = useH5Stack()
  const { m } = useLocale()

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="ecoin-confirm-backdrop"
          data-h5-stack={h5Stack ? '' : undefined}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ecoin-confirm-title"
          initial={h5Stack ? { x: '100%' } : { opacity: 0 }}
          animate={h5Stack ? { x: 0 } : { opacity: 1 }}
          exit={
            h5Stack
              ? { x: '100%', transition: h5StackExitTransition }
              : { opacity: 0 }
          }
          transition={h5Stack ? h5StackEnterTransition : undefined}
          onClick={h5Stack || busy ? undefined : onCancel}
        >
          <motion.div
            className="ecoin-confirm-card"
            initial={h5Stack ? false : { opacity: 0, y: 14, scale: 0.98 }}
            animate={h5Stack ? undefined : { opacity: 1, y: 0, scale: 1 }}
            exit={h5Stack ? undefined : { opacity: 0, y: 10, scale: 0.99 }}
            transition={h5Stack ? undefined : { type: 'spring', stiffness: 420, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
          >
            {h5Stack ? (
              <div className="ecoin-confirm__stack-bar">
                <H5StackBack onClick={onCancel} label={m.nav.back} disabled={busy} />
                <h2 id="ecoin-confirm-title" className="h5-stack-nav-title">
                  {title}
                </h2>
              </div>
            ) : (
              <h2 id="ecoin-confirm-title" className="ecoin-confirm-card__title">
                {title}
              </h2>
            )}
            <p className="ecoin-confirm-card__lead">{lead}</p>
            <dl className="ecoin-confirm-card__rows">
              <div className="ecoin-confirm-card__row">
                <dt className="ecoin-confirm-card__label">{amountLabel}</dt>
                <dd className="ecoin-confirm-card__amount">
                  <ECoinDisplay value={amount} variant="inline" locale={locale} />
                </dd>
              </div>
              {balance != null ? (
                <div className="ecoin-confirm-card__row">
                  <dt className="ecoin-confirm-card__label">{balanceLabel}</dt>
                  <dd>
                    <ECoinDisplay value={balance} variant="inline" locale={locale} />
                  </dd>
                </div>
              ) : null}
            </dl>
            <div className="ecoin-confirm-card__actions">
              {!h5Stack ? (
                <button
                  type="button"
                  className="ecoin-confirm-card__ghost"
                  disabled={busy}
                  onClick={onCancel}
                >
                  {cancelLabel}
                </button>
              ) : null}
              <button
                type="button"
                className="ecoin-confirm-card__primary"
                disabled={busy}
                onClick={onConfirm}
              >
                {busy ? confirmingLabel : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}