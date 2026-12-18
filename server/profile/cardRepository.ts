import type { UserTagGroups } from '@/data/presetTags'
import type { UserTagMeta } from '@/types/tagMeta'
import type { ProfileExtras } from '@/types/profileExtras'
import type { UserBadge } from '@/types/userBadge'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type UserCardDoc = Partial<ProfileExtras> & {
  userId: string
  displayName: string
  role: string
  bio: string
  tagGroups: UserTagGroups
  tagMeta?: UserTagMeta
  country: string
  province: string
  location: string
  scene: string
  image: string
  /** 细分行业 id（industryTaxonomy） */
  industryId?: string
  /** 行业识别置信度；手动修正为 1 */
  industryConfidence?: number
  industrySource?: 'auto' | 'manual'
  industryReason?: string
  industryVersion?: number
  valuePanelStyle?: string
  isPublicAccount?: boolean
  /** 是否允许被全站自然语言搜索，默认 true */
  discoverable?: boolean
  /** 隐藏关注/粉丝数与列表（仅本人可见），默认 false=公开 */
  hideFollowStats?: boolean
  publicAccountEnabledAt?: string
  /** 后台打的身份标签（VIP / 联合创始人等） */
  badges?: UserBadge[]
  updatedAt: string
}

export async function getUserCard(userId: string): Promise<UserCardDoc | null> {
  if (!mongoEnabled()) return null
  const db = await getDb()
  return db.collection<UserCardDoc>('user_cards').findOne({ userId })
}

export async function getUserCardsByIds(userIds: string[]): Promise<Map<string, UserCardDoc>> {
  const map = new Map<string, UserCardDoc>()
  const ids = [...new Set(userIds.filter(Boolean))]
  if (!ids.length || !mongoEnabled()) return map
  const db = await getDb()
  const rows = await db
    .collection<UserCardDoc>('user_cards')
    .find({ userId: { $in: ids } })
    .toArray()
  for (const row of rows) map.set(row.userId, row)
  return map
}

export async function upsertUserCard(card: UserCardDoc): Promise<UserCardDoc> {
  if (!mongoEnabled()) {
    throw new Error('MONGODB_URI 未配置，无法保存名片')
  }
  const db = await getDb()
  const payload = { ...card, updatedAt: new Date().toISOString() }
  await db.collection<UserCardDoc>('user_cards').updateOne(
    { userId: card.userId },
    { $set: payload },
    { upsert: true },
  )
  return payload
}