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
    .find({ isPublicAccount: true, isAiPersona: { $ne: true }, syntheticSearchFingerprint: { $exists: false } })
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
/** 全网可发现用户：所有有资料卡的用户（排除自己、屏蔽），用于自然语言全网搜索 */
export async function listAllDiscoverablePeople(excludeUserId: string | null): Promise<Person[]> {
  if (!mongoEnabled()) return []
  const db = await getDb()
  const rows = await db
    .collection<UserCardDoc>('user_cards')
    .find({ discoverable: { $ne: false }, isAiPersona: { $ne: true }, syntheticSearchFingerprint: { $exists: false } })
    .limit(1000)
    .toArray()
  const hidden = await hiddenUserIds(excludeUserId)
  const ids = rows
    .map((r) => r.userId)
    .filter((id) => id && id !== excludeUserId && !hidden.has(id))
  if (!ids.length) return []
  const map = await resolvePeople(ids)
  const out: Person[] = []
  for (const id of ids) {
    const person = map.get(id)
    if (!person) continue
    out.push({ ...person, visibility: 'public', degree: undefined, pathNames: undefined, source: 'local' })
  }
  return out
}
