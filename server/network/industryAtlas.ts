import { getDb } from '@server/db/mongo'
import { defaultAvatar } from '@server/defaultAvatar'
import type { UserCardDoc } from '@server/profile/cardRepository'
import { hiddenUserIds } from '@server/social/blocks'
import { atlasIndustries } from '@/lib/industryAtlas'
import type { AtlasData } from '@/types/industryAtlas'
import { listPeerIds } from './repository'

const leaves = new Set(atlasIndustries.map(item => item.industryId))

/** 图鉴只读取自己的有效一度关系。入口只需要行业 ID，不加载好友头像或简介。 */
export async function loadIndustryAtlas(userId: string, summary = false): Promise<AtlasData> {
  const [peers, hidden] = await Promise.all([listPeerIds(userId), hiddenUserIds(userId)])
  const ids = [...new Set(peers.filter(id => id && id !== userId && !hidden.has(id)))]
  const data: AtlasData = { userId, unlocked: [], total: leaves.size, people: [] }
  if (!ids.length) return data

  const db = await getDb()
  const [users, cards] = await Promise.all([
    db.collection<{ id: string }>('users').distinct('id', {
      id: { $in: ids }, deactivatedAt: { $exists: false },
    }),
    db.collection<UserCardDoc>('user_cards').find({
      userId: { $in: ids }, syntheticSearchFingerprint: { $exists: false },
    }, { projection: { _id: 0, userId: 1, industryId: 1, ...(!summary && { displayName: 1, image: 1, bio: 1 }) } }).toArray(),
  ])
  const active = new Set(users)
  const unlocked = new Set<string>()
  for (const { userId: id, industryId, displayName, image, bio } of cards) {
    if (!industryId || !leaves.has(industryId) || !active.delete(id)) continue
    unlocked.add(industryId)
    if (summary) continue
    const name = displayName?.trim() || '用户'
    data.people.push({ id, name, image: image?.trim() || defaultAvatar(id), bio: bio ?? '', industryId })
  }
  data.unlocked = [...leaves].filter(id => unlocked.has(id))
  data.people.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  return data
}
