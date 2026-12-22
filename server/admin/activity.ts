import type { Db, Document } from 'mongodb'
import type { ActivePerson, AdminAction } from '@/types/admin'
import { USER_BADGE_PRESETS } from '@/types/userBadge'

export const DAY = 86_400_000
export const dayAt = (ms: number) => new Date(ms + 8 * 3600_000).toISOString().slice(0, 10)
export const midnight = (date: string) => new Date(date + 'T00:00:00+08:00').toISOString()
// 工作台自身访问不能计入产品活跃。
export const productPath = { $not: /^\/admin(?:[/?#]|$)/ }
export const visibleEvent = { path: productPath, type: { $ne: 'pet.customize' } }
export const trackedUser = { $type: 'string', $ne: '' }
export const registered = (field: string) => [
  { $lookup: { from: 'users', localField: field, foreignField: 'id',
    pipeline: [{ $project: { _id: 0, id: 1, createdAt: 1, phoneMasked: 1, displayName: 1 } }, { $limit: 1 }], as: 'account' } },
  { $unwind: '$account' },
]

type DirectoryEntry = {
  id: string
  displayName?: string
  createdAt?: string
  phoneMasked?: string
  action?: AdminAction
  hasBeast?: boolean
}

export type UserQuery = {
  q?: string
  sort?: string
  period?: string
  badge?: string
  pet?: string
  page?: number
  limit?: number
}

const intervals = new Map([['24h', 1], ['7d', 7], ['30d', 30]])
const presetNames = USER_BADGE_PRESETS.map(p => p.text)
const pageNumber = (n: number | undefined, fallback: number) =>
  n !== undefined && Number.isSafeInteger(n) && n > 0 ? n : fallback

function lastAction(now: string) {
  return [
    { $lookup: {
      from: 'analytics_events', localField: 'id', foreignField: 'userId', as: 'action',
      pipeline: [
        { $match: { ...visibleEvent, createdAt: { $lte: now } } },
        { $sort: { createdAt: -1 } }, { $limit: 1 },
        { $project: { _id: 0, type: 1, path: 1, createdAt: 1 } },
      ],
    } },
    { $set: { action: { $first: '$action' } } },
  ]
}

// Only the current game and its paid transactions count, even on mixed legacy accounts.
const beastCosts = {
  rideCost: { $sum: '$sparkRides.price' },
  marketCost: { $sum: '$purchases.price' },
  drawCost: { $add: [{ $sum: '$draws.price' }, { $sum: '$packs.price' }, { $sum: '$scenes.price' }] },
}
export const beastOnly = [
  { $set: beastCosts },
  { $set: { spent: { $add: ['$rideCost', '$marketCost', '$drawCost'] } } },
  { $match: { $or: [{ beast: { $type: 'object' } }, { spent: { $gt: 0 } }] } },
]
const petLookup = [
  { $lookup: { from: 'user_pets', localField: 'id', foreignField: 'userId', as: 'pet',
    pipeline: [...beastOnly, { $project: { _id: 0, paid: { $gt: ['$spent', 0] } } }] } },
  { $set: { hasBeast: { $gt: [{ $size: '$pet' }, 0] } } },
]

/** 短时间段先扫事件索引，按用户保留最新一条。没有时间限制时，包含从未活跃的账号。 */
export async function directory(db: Db, query: UserQuery, now: Date) {
  const limit = Math.min(100, pageNumber(query.limit, 40))
  const page = Math.min(10_000_000, pageNumber(query.page, 1))
  const until = now.toISOString()
  const days = intervals.get(query.period ?? '')
  const since = query.period === 'today' ? midnight(dayAt(+now)) : days ? new Date(+now - days * DAY).toISOString() : null
  const byActivity = query.sort === 'active'
  const filterByAction = query.period === 'inactive' || query.period === 'never'
  const pet = query.pet && ['owned', 'none', 'paid'].includes(query.pet) ? query.pet : undefined
  const badge = query.badge
  const pipeline: Document[] = since ? [
    { $match: { ...visibleEvent, userId: trackedUser, createdAt: { $gte: since, $lte: until } } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$userId', action: { $first: { type: '$type', path: '$path', createdAt: '$createdAt' } } } },
    ...registered('_id'),
    { $replaceWith: { $mergeObjects: ['$account', { action: '$action' }] } },
  ] : [
    { $match: { id: trackedUser } },
    { $project: { _id: 0, id: 1, displayName: 1, createdAt: 1, phoneMasked: 1 } },
  ]
  const text = query.q?.trim().slice(0, 80)
  if (text || badge) {
    pipeline.push({ $lookup: { from: 'user_cards', localField: 'id', foreignField: 'userId', as: 'card',
      pipeline: [{ $project: { displayName: 1, 'badges.text': 1 } }] } })
    if (text) {
      const literal = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
      pipeline.push({ $match: { $or: [
        { id: text }, { displayName: literal(text) }, { 'card.displayName': literal(text) },
        { phoneMasked: literal(text.replace(/\s/g, '')) },
      ] } })
    }
    if (badge) {
      const match = badge === 'custom' ? { 'card.badges': { $elemMatch: { text: { $nin: presetNames } } } }
        : badge === 'none' ? { 'card.badges.0': { $exists: false } }
        : { 'card.badges.text': badge }
      pipeline.push({ $match: match })
    }
  }
  if (pet) {
    pipeline.push(...petLookup, { $match: pet === 'paid' ? { 'pet.paid': true }
      : { hasBeast: pet === 'owned' } })
  }
  const needAction = byActivity || filterByAction
  if (!since && needAction) pipeline.push(...lastAction(until))
  if (query.period === 'inactive') {
    const cutoff = new Date(+now - 30 * DAY).toISOString()
    pipeline.push({ $match: { createdAt: { $lt: cutoff }, $or: [
      { 'action.createdAt': { $lt: cutoff } }, { action: { $exists: false } },
    ] } })
  }
  if (query.period === 'never') pipeline.push({ $match: { action: { $exists: false } } })
  const sort = byActivity ? { 'action.createdAt': -1, createdAt: -1, id: 1 } : { createdAt: -1, id: 1 }
  pipeline.push(
    { $project: { card: 0, pet: 0 } },
    { $sort: sort },
    { $facet: {
      count: [{ $count: 'n' }],
      rows: [
        { $skip: (page - 1) * limit }, { $limit: limit },
        ...(!since && !needAction ? lastAction(until) : []),
        ...(!pet ? petLookup : []),
      ],
    } },
  )
  const [result] = await db.collection(since ? 'analytics_events' : 'users')
    .aggregate<{ rows: DirectoryEntry[]; count: { n: number }[] }>(pipeline, { allowDiskUse: true }).toArray()
  return { rows: result.rows, total: result.count[0]?.n ?? 0, page, limit }
}

export async function recentActive(db: Db, now: Date): Promise<{ users: ActivePerson[]; total: number }> {
  const { rows, total } = await directory(db, { period: '24h', sort: 'active', limit: 5 }, now)
  if (!rows.length) return { users: [], total: 0 }
  const cards = await db.collection('user_cards').find({ userId: { $in: rows.map(row => row.id) } })
    .project({ userId: 1, displayName: 1 }).toArray()
  const names = new Map(cards.map(card => [card.userId, card.displayName]))
  const users = rows.map(row => ({ id: row.id, displayName: names.get(row.id) || row.displayName || '', action: row.action! }))
  return { users, total }
}
