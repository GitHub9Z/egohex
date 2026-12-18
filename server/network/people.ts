import { defaultAvatar } from '@server/defaultAvatar'
import { findUserById } from '@server/auth/store'
import { getUserCard, getUserCardsByIds } from '@server/profile/cardRepository'
import { flattenTagGroups, defaultTagGroups, type UserTagGroups } from '@/data/presetTags'
import { syncTagMeta } from '@/lib/tagMeta'
import { formatUserRegion, migrateLegacyRegion } from '@/lib/userRegion'
import { resolveValuePanelStyle } from '@/types/valuePanelStyle'
import type { ValuePanelStyle } from '@/types/valuePanelStyle'
import { cleanUserBadges } from '@/types/userBadge'
import type { Person } from '@/types/person'
import { hiddenUserIds } from '@server/social/blocks'
import { listPeerIds } from './repository'

function avatarForUser(userId: string, displayName: string): string {
  return defaultAvatar(`${userId}-${displayName}`)
}

async function resolvePerson(userId: string): Promise<Person | null> {
  const [card, user] = await Promise.all([getUserCard(userId), findUserById(userId)])
  if (!card && !user) return null
  const displayName = (card?.displayName || user?.displayName || '用户').trim() || '用户'
  const region = card
    ? migrateLegacyRegion({
        country: card.country ?? '',
        province: card.province ?? '',
        location: card.location ?? '',
      })
    : { country: '', province: '', location: '' }
  return {
    id: userId,
    name: displayName,
    role: card?.role ?? '',
    bio: card?.bio ?? '',
    image: card?.image?.trim() || avatarForUser(userId, displayName),
    location: card ? formatUserRegion(region) : undefined,
    country: region.country || undefined,
    province: region.province || undefined,
    regionCity: region.location || undefined,
    valuePanelStyle: resolveValuePanelStyle(card?.valuePanelStyle) as ValuePanelStyle,
    tagGroups: (card?.tagGroups ?? defaultTagGroups()) as UserTagGroups,
    tagMeta: syncTagMeta(card?.tagGroups ?? defaultTagGroups(), card?.tagMeta),
    highlights: card?.tagGroups ? flattenTagGroups(card.tagGroups) : [],
    ...(card?.badges?.length ? { badges: cleanUserBadges(card.badges) } : {}),
    source: 'local',
  }
}

export async function resolvePeople(ids: string[]): Promise<Map<string, Person>> {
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
      const region = card
        ? migrateLegacyRegion({
            country: card.country ?? '',
            province: card.province ?? '',
            location: card.location ?? '',
          })
        : { country: '', province: '', location: '' }
      map.set(id, {
        id,
        name: displayName,
        role: card?.role ?? '',
        bio: card?.bio ?? '',
        image: card?.image?.trim() || avatarForUser(id, displayName),
        location: card ? formatUserRegion(region) : undefined,
        country: region.country || undefined,
        province: region.province || undefined,
        regionCity: region.location || undefined,
        valuePanelStyle: resolveValuePanelStyle(card?.valuePanelStyle) as ValuePanelStyle,
        tagGroups: (card?.tagGroups ?? defaultTagGroups()) as UserTagGroups,
        tagMeta: syncTagMeta(card?.tagGroups ?? defaultTagGroups(), card?.tagMeta),
        highlights: card?.tagGroups ? flattenTagGroups(card.tagGroups) : [],
        ...(card?.badges?.length ? { badges: cleanUserBadges(card.badges) } : {}),
        source: 'local',
      })
    }),
  )
  return map
}

/** 当前用户的一度 + 二度真实人脉（含路径姓名） */
export async function listNetworkPeople(userId: string): Promise<Person[]> {
  const hidden = await hiddenUserIds(userId)
  const directIds = (await listPeerIds(userId)).filter((id) => !hidden.has(id))
  if (directIds.length === 0) return []

  const secondByBridge = new Map<string, string>()
  await Promise.all(
    directIds.map(async (peerId) => {
      const peers = await listPeerIds(peerId)
      for (const farId of peers) {
        if (farId === userId || directIds.includes(farId) || hidden.has(farId)) continue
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

  const direct = new Set(directIds)
  return result
    .map((p) => ({ ...p, canDm: direct.has(p.id) }))
    .sort((a, b) => (a.degree ?? 3) - (b.degree ?? 3) || a.name.localeCompare(b.name, 'zh'))
}

export async function resolvePersonById(userId: string): Promise<Person | null> {
  return resolvePerson(userId)
}
