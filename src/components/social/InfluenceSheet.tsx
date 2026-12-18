'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useLocale } from '@/context/LocaleContext'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { formatCount } from '@/lib/socialFormat'
import type { ProfileInfluence } from '@/types/profileView'
import './FollowListSheet.css'
import './InfluenceSheet.css'

type Props = {
  open: boolean
  influence: ProfileInfluence
  isSelf: boolean
  onClose: () => void
  /** 职业体检页已在当前页时不必再跳转 */
  showCareerLink?: boolean
}

const EXIT_MS = 180

export function InfluenceSheet({ open, influence, isSelf, onClose, showCareerLink = true }: Props) {
  const { locale, m } = useLocale()
  const d = m.social.profile.influenceDetail
  const [shown, setShown] = useState(open)
  const [closing, setClosing] = useState(false)
  useBodyScrollLock(open)
  useEscapeKey(open, onClose)

  useEffect(() => {
    if (open) {
      setShown(true)
      setClosing(false)
      return
    }
    if (!shown) return
    setClosing(true)
    const t = window.setTimeout(() => {
      setShown(false)
      setClosing(false)
    }, EXIT_MS)
    return () => window.clearTimeout(t)
  }, [open, shown])

  if (!shown || typeof document === 'undefined') return null

  const rows = [
    { key: 'posts', label: d.posts, value: influence.posts },
    { key: 'stars', label: d.stars, value: influence.stars },
    { key: 'tasks', label: d.tasks, value: influence.tasks },
  ] as const

  return createPortal(
    <div className={`follow-sheet${closing ? ' is-closing' : ''}`} role="presentation" onClick={onClose}>
      <div
        className="follow-sheet__panel influence-sheet__panel"
        role="dialog"
        aria-labelledby="influence-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="follow-sheet__grip" aria-hidden />
        <header className="follow-sheet__head">
          <span />
          <h2 id="influence-sheet-title">{d.title}</h2>
          <button type="button" className="follow-sheet__close" aria-label={m.social.common.cancel} onClick={onClose}>
            <X size={18} aria-hidden />
          </button>
        </header>
        <div className="influence-sheet__body">
          <p className="influence-sheet__total">
            <strong>{formatCount(influence.authority, locale)}</strong>
            <span>{d.total}</span>
          </p>
          <dl className="influence-sheet__rows">
            {rows.map((row) => (
              <div key={row.key}>
                <dt>{row.label}</dt>
                <dd>{formatCount(row.value, locale)}</dd>
              </div>
            ))}
          </dl>
          <p className="influence-sheet__hint">{d.hint}</p>
          {isSelf && showCareerLink ? (
            <Link href="/career" className="s-btn s-btn--primary influence-sheet__cta" onClick={onClose}>
              {d.openCareer}
            </Link>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  )
}
