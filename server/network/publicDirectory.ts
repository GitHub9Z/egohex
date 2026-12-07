import { getDb, mongoEnabled } from '@server/db/mongo'
import type { UserCardDoc } from '@server/profile/cardRepository'
import { hiddenUserIds } from '@server/social/blocks'
import { resolvePeople } from './people'
import type { Person } from '@/types/person'

export async function listPublicDiscoverablePeople(excludeUserId: string | null): Promise<Person[]> {
  if (!mongoEnabled()) return []

  const db = await getDb()
  const rows = await db
    .collection<UserCardDoc>('user_cards')
    .find({ isPublicAccount: true })
    .limit(500)
    .toArray()

  const hidden = await hiddenUserIds(excludeUserId)
  const ids = rows
    .map((r) => r.userId)
    .filter((id) => id && id !== excludeUserId && !hidden.has(id))

  if (!ids.length) return []

  const map = await resolvePeople(ids)
  const result: Person[] = []
  for (const id of ids) {
    const person = map.get(id)
    if (!person) continue
    result.push({
      ...person,
      visibility: 'public',
      degree: undefined,
      pathNames: undefined,
      source: 'local',
    })
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
}