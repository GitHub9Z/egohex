'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { fetchFollowList } from '@/api/social'
import { AvatarImage } from '@/components/AvatarImage'
import { useLocale } from '@/context/LocaleContext'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { EmptyState } from '@/components/EmptyState'
import { ListRowsSkeleton } from '@/components/skeletons/PageSkeletons'
import type { Person } from '@/types/person'

type Props = {
  userId: string
  kind: 'followers' | 'following' | null
  onClose: () => void
}

export function FollowListSheet({ userId, kind, onClose }: Props) {
  const { m } = useLocale()
  const s = m.social
  const [people, setPeople] = useState<Person[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useBodyScrollLock(Boolean(kind))
  useEscapeKey(Boolean(kind), onClose)

  useEffect(() => {
    if (!kind) return
    setPeople(null)
    setError(null)
    void fetchFollowList(userId, kind)
      .then(setPeople)
      .catch((e) => setError(e instanceof Error ? e.message : s.common.loadFailed))
  }, [userId, kind, s.common.loadFailed])

  if (!kind) return null
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <span>{kind === 'followers' ? s.profile.followers : s.profile.following}</span>
          <button type="button" className="page-shell__back" onClick={onClose} aria-label={s.common.cancel}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="sheet__body">
          {error ? <p className="s-error" style={{ padding: '1rem' }}>{error}</p> : null}
          {!people && !error ? <ListRowsSkeleton count={5} /> : null}
          {people && !people.length ? <EmptyState compact description={s.profile.listEmpty} /> : null}
          {people?.length ? (
            <ul className="s-list">
              {people.map((p) => (
                <li key={p.id}>
                  <Link href={`/u/${p.id}`} className="s-list__item" onClick={onClose}>
                    <AvatarImage src={p.image} alt="" className="s-list__avatar" />
                    <span className="s-list__main">
                      <strong>{p.name}</strong>
                      {p.role ? <span className="s-list__time">{p.role}</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  )
}
