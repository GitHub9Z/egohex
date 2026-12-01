import { findUserById } from '@server/auth/store'
import { getUserCard, getUserCardsByIds } from '@server/profile/cardRepository'
import { flattenTagGroups } from '@/data/presetTags'
import type { Person } from '@/types/person'
import { listPeerIds } from './repository'

function defaultAvatar(userId: string, displayName: string): string {
  const seed = encodeURIComponent(`${userId}-${displayName}`)
  return `https://api.dicebear.com/7.x/notionists/svg?seed=${seed}&backgroundColor=f4f4f5`
}

async function resolvePerson(userId: string): Promise<Person | null> {
  const [card, user] = await Promise.all([getUserCard(userId), findUserById(userId)])
  if (!card && !user) return null
  const displayName = (card?.displayName || user?.displayName || '用户').trim() || '用户'
  return {
    id: userId,
    name: displayName,
    role: card?.role ?? '',
    bio: card?.bio ?? '',
    image: card?.image?.trim() || defaultAvatar(userId, displayName),
    location: card?.location || undefined,
    highlights: card?.tagGroups ? flattenTagGroups(card.tagGroups) : [],
    source: 'local',
  }
}

async function resolvePeople(ids: string[]): Promise<Map<string, Person>> {
  const unique = [...new Set(ids.filter(Boolean))]
  const map = new Map<string, Person>()
  if (unique.length === 0) return map

  const cards = await getUserCardsByIds(unique)
  await Promise.all(
    unique.map(async (id) => {
      const card = cards.get(id) ?? null
      const user = await findUserById(id)
      if (!card && !user) return
      const displayName = (card?.displayName || user?.displayName || '用户').trim() || '用户'
      map.set(id, {
        id,
        name: displayName,
        role: card?.role ?? '',
        bio: card?.bio ?? '',
        image: card?.image?.trim() || defaultAvatar(id, displayName),
        location: card?.location || undefined,
        highlights: card?.tagGroups ? flattenTagGroups(card.tagGroups) : [],
        source: 'local',
      })
    }),
  )
  return map
}

/** 当前用户的一度 + 二度真实人脉（含路径姓名） */
export async function listNetworkPeople(userId: string): Promise<Person[]> {
  const directIds = await listPeerIds(userId)
  if (directIds.length === 0) return []

  const secondByBridge = new Map<string, string>()
  await Promise.all(
    directIds.map(async (peerId) => {
      const peers = await listPeerIds(peerId)
      for (const farId of peers) {
        if (farId === userId || directIds.includes(farId)) continue
        if (!secondByBridge.has(farId)) secondByBridge.set(farId, peerId)
      }
    }),
  )

  const allIds = [...directIds, ...secondByBridge.keys()]
  const peopleMap = await resolvePeople(allIds)
  const result: Person[] = []

  for (const peerId of directIds) {
    const person = peopleMap.get(peerId)
    if (!person) continue
    result.push({
      ...person,
      degree: 1,
      pathNames: ['你', person.name],
    })
  }

  for (const [farId, bridgeId] of secondByBridge) {
    const person = peopleMap.get(farId)
    if (!person) continue
    const bridge = peopleMap.get(bridgeId)
    result.push({
      ...person,
      degree: 2,
      pathNames: ['你', bridge?.name ?? '好友', person.name],
    })
  }

  return result.sort((a, b) => (a.degree ?? 3) - (b.degree ?? 3) || a.name.localeCompare(b.name, 'zh'))
}

export async function resolvePersonById(userId: string): Promise<Person | null> {
  return resolvePerson(userId)
}
