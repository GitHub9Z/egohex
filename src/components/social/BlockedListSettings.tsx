'use client'

import { useEffect, useState } from 'react'
import { fetchBlockedPeople, setBlocked } from '@/api/social'
import { EmptyState } from '@/components/EmptyState'
import { AvatarImage } from '@/components/AvatarImage'
import { useLocale } from '@/context/LocaleContext'
import type { Person } from '@/types/person'

export function BlockedListSettings() {
  const { m } = useLocale()
  const b = m.social.blocked
  const [people, setPeople] = useState<Person[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void fetchBlockedPeople()
      .then(setPeople)
      .catch((e) => setError(e instanceof Error ? e.message : m.social.common.loadFailed))
  }, [m.social.common.loadFailed])

  const unblock = async (id: string) => {
    try {
      await setBlocked(id, false)
      setPeople((list) => list?.filter((p) => p.id !== id) ?? null)
    } catch (e) {
      setError(e instanceof Error ? e.message : m.social.common.loadFailed)
    }
  }

  return (
    <section className="profile-hub__blocked">
      <p className="profile-hub__settings-title">{b.title}</p>
      {error ? <p className="profile-hub__setup-error">{error}</p> : null}
      {people && !people.length ? <EmptyState compact description={b.empty} /> : null}
      {people?.length ? (
        <ul className="profile-hub__blocked-list">
          {people.map((p) => (
            <li key={p.id}>
              <AvatarImage src={p.image} alt="" className="profile-hub__blocked-avatar" />
              <span>{p.name}</span>
              <button type="button" className="profile-hub__ghost" onClick={() => void unblock(p.id)}>
                {b.unblock}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
