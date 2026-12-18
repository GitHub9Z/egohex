'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { fetchFollowList } from '@/api/social'
import { AvatarImage } from '@/components/AvatarImage'
import { useLocale } from '@/context/LocaleContext'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { ListRowsSkeleton } from '@/components/skeletons/PageSkeletons'
import { formatCount } from '@/lib/socialFormat'
import { bioFirstLine } from '@/lib/bioDisplay'
import type { Person } from '@/types/person'
import './FollowListSheet.css'

type Kind = 'followers' | 'following'

type Props = {
  userId: string
  kind: Kind | null
  counts: Record<Kind, number>
  onKindChange: (kind: Kind) => void
  onClose: () => void
}

const EXIT_MS = 180
const TABS: Kind[] = ['following', 'followers']

export function FollowListSheet({ userId, kind, counts, onKindChange, onClose }: Props) {
  const { m, locale } = useLocale()
  const s = m.social
  const [shown, setShown] = useState<Kind | null>(kind)
  const [prevKind, setPrevKind] = useState(kind)
  const [closing, setClosing] = useState(false)
  const [lists, setLists] = useState<Partial<Record<Kind, Person[]>>>({})
  const [errors, setErrors] = useState<Partial<Record<Kind, string>>>({})
  useBodyScrollLock(Boolean(kind))
  useEscapeKey(Boolean(kind), onClose)

  if (kind !== prevKind) {
    setPrevKind(kind)
    if (kind) {
      setShown(kind)
      setClosing(false)
    } else if (shown) {
      setClosing(true)
    }
  }

  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(() => {
      setShown(null)
      setClosing(false)
      setLists({})
      setErrors({})
    }, EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [closing])

  useEffect(() => {
    if (!kind || lists[kind]) return
    let cancelled = false
    void fetchFollowList(userId, kind)
      .then((people) => {
        if (!cancelled) setLists((prev) => ({ ...prev, [kind]: people }))
      })
      .catch((e) => {
        if (!cancelled) setErrors((prev) => ({ ...prev, [kind]: e instanceof Error ? e.message : s.common.loadFailed }))
      })
    return () => {
      cancelled = true
    }
  }, [userId, kind, lists, s.common.loadFailed])

  if (!shown || typeof document === 'undefined') return null
  const people = lists[shown]
  const error = errors[shown]

  return createPortal(
    <div className={`follow-sheet${closing ? ' is-closing' : ''}`} onClick={onClose}>
      <div
        className="follow-sheet__panel"
        role="dialog"
        aria-modal="true"
        aria-label={s.profile[shown]}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="follow-sheet__grip" aria-hidden />
        <div className="follow-sheet__head">
          <span aria-hidden />
          <div className="follow-sheet__tabs" role="tablist">
            {TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={tab === shown}
                className={`follow-sheet__tab${tab === shown ? ' is-active' : ''}`}
                onClick={() => onKindChange(tab)}
              >
                {s.profile[tab]}
                <span className="follow-sheet__count">{formatCount(counts[tab], locale)}</span>
              </button>
            ))}
          </div>
          <button type="button" className="follow-sheet__close" onClick={onClose} aria-label={s.common.cancel}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="follow-sheet__body">
          {error ? (
            <p className="follow-sheet__state">{error}</p>
          ) : !people ? (
            <ListRowsSkeleton count={6} />
          ) : !people.length ? (
            <p className="follow-sheet__state">
              {shown === 'following' ? s.profile.followingEmpty : s.profile.followersEmpty}
            </p>
          ) : (
            <ul className="follow-sheet__list">
              {people.map((p) => (
                <li key={p.id}>
                  <Link href={`/u/${p.id}`} className="follow-sheet__row" onClick={onClose}>
                    <AvatarImage src={p.image} alt="" className="follow-sheet__avatar" />
                    <span className="follow-sheet__main">
                      <span className="follow-sheet__name">{p.name}</span>
                      {p.bio ? <span className="follow-sheet__role">{bioFirstLine(p.bio)}</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
