'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useLocale } from '@/context/LocaleContext'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { formatCount } from '@/lib/socialFormat'
import type { InfluencePostActions } from '@/types/career'
import type { ProfileInfluence } from '@/types/profileView'
import '@/styles/social/controls.css'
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
const EMPTY_ACTIONS: InfluencePostActions = { publish: 0, read: 0, like: 0, share: 0, comment: 0 }
const ACTION_POINTS = { publish: 5, read: 1, like: 2, share: 2, comment: 3 } as const
const ACTION_ORDER = ['publish', 'read', 'like', 'share', 'comment'] as const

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

  const actions = influence.postActions ?? EMPTY_ACTIONS
  const actionRows = ACTION_ORDER.map((key) => ({
    key,
    label: d[key],
    value: actions[key],
    unit: d.unit(ACTION_POINTS[key]),
  }))

  return createPortal(
    <div className={`follow-sheet${closing ? ' is-closing' : ''}`} role="presentation" onClick={onClose}>
      <div
        className="follow-sheet__panel influence-sheet__panel"
        role="dialog"
        aria-modal="true"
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
            <span>{d.total}</span>
            <strong>{formatCount(influence.authority, locale)}</strong>
          </p>

          <section className="influence-sheet__group" aria-label={d.posts}>
            <div className="influence-sheet__group-head">
              <span>{d.posts}</span>
              <strong>{formatCount(influence.posts, locale)}</strong>
            </div>
            <dl className="influence-sheet__rows influence-sheet__rows--actions">
              {actionRows.map((row) => (
                <div key={row.key}>
                  <dt>
                    {row.label}
                    <small>{row.unit}</small>
                  </dt>
                  <dd>{formatCount(row.value, locale)}</dd>
                </div>
              ))}
            </dl>
          </section>

          <dl className="influence-sheet__rows">
            <div>
              <dt>
                {isSelf ? (
                  <Link href="/me/pet?tab=tasks" className="influence-sheet__link" onClick={onClose}>
                    {d.stars}
                    <small>{d.openStars}</small>
                  </Link>
                ) : (
                  d.stars
                )}
              </dt>
              <dd>{formatCount(influence.stars, locale)}</dd>
            </div>
            <div>
              <dt>{d.tasks}</dt>
              <dd>{formatCount(influence.tasks, locale)}</dd>
            </div>
            {!!influence.codes && <div><dt>CDK 兑换</dt><dd>{formatCount(influence.codes, locale)}</dd></div>}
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
