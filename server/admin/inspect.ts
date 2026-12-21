import { getDb, mongoEnabled } from '@server/db/mongo'
import { getAdminPet } from '@server/pet/store'
import { publicPet } from '@/lib/pixelPet'
import { directory, productPath, type UserQuery } from './activity'
import { cleanUserBadges, type UserBadge } from '@/types/userBadge'

import type { AdminEventRow, AdminUserDetail, AdminUsersPage, AdminUserSummary } from '@/types/admin'
export type { AdminEventRow, AdminUserDetail, AdminUserSummary } from '@/types/admin'

type UserRow = {
  id?: string
  phoneMasked?: string
  displayName?: string
  createdAt?: string
}

type CardRow = {
  userId: string
  displayName?: string
  role?: string
  bio?: string
  country?: string
  province?: string
  location?: string
  image?: string
  isPublicAccount?: boolean
  badges?: UserBadge[]
}

async function nameMap(ids: string[]): Promise<Map<string, { name: string; role: string }>> {
  const db = await getDb()
  const unique = [...new Set(ids.filter(Boolean))]
  if (!unique.length) return new Map()
  const rows = await db
    .collection<CardRow>('user_cards')
    .find({ userId: { $in: unique } })
    .project({ userId: 1, displayName: 1, bio: 1, _id: 0 })
    .toArray()
  const map = new Map(
    rows.map((r) => [
      r.userId,
      { name: r.displayName ?? '', role: (r.bio ?? '').trim().slice(0, 48) },
    ]),
  )
  const missing = unique.filter((id) => !map.has(id))
  if (missing.length) {
    const users = await db
      .collection<UserRow>('users')
      .find({ id: { $in: missing } })
      .project({ id: 1, displayName: 1, _id: 0 })
      .toArray()
    for (const u of users) if (u.id) map.set(u.id, { name: u.displayName ?? '', role: '' })
  }
  return map
}

export async function listAdminUsers(q = '', limit = 40): Promise<AdminUserSummary[]> {
  return (await adminUsersPage({ q, limit })).users
}

export async function adminUsersPage(query: UserQuery, now = new Date()): Promise<AdminUsersPage> {
  const generatedAt = now.toISOString()
  if (!mongoEnabled()) return { users: [], page: 1, total: 0, limit: 40, generatedAt }
  const db = await getDb()
  const { rows: users, ...paging } = await directory(db, query, now)
  const ids = users.map(u => u.id)
  if (!ids.length) return { users: [], ...paging, generatedAt }

  const [cards, postAgg, connRows, followRows] = await Promise.all([
    db
      .collection<CardRow>('user_cards')
      .find({ userId: { $in: ids } })
      .project({ userId: 1, displayName: 1, badges: 1, _id: 0 })
      .toArray(),
    db
      .collection('posts')
      .aggregate<{ _id: string; n: number }>([
        { $match: { authorId: { $in: ids }, deletedAt: { $exists: false } } },
        { $group: { _id: '$authorId', n: { $sum: 1 } } },
      ])
      .toArray(),
    db
      .collection<{ userLow: string; userHigh: string; createdAt: string }>('connections')
      .find({ $or: [{ userLow: { $in: ids } }, { userHigh: { $in: ids } }] })
      .toArray(),
    db
      .collection<{ followerId: string; followeeId: string }>('follows')
      .find({ $or: [{ followerId: { $in: ids } }, { followeeId: { $in: ids } }] })
      .toArray(),
  ])

  const cardMap = new Map(cards.map((c) => [c.userId, c]))
  const postCount = new Map(postAgg.map((r) => [r._id, r.n]))
  const wanted = new Set(ids)
  const connCount = new Map<string, number>()
  for (const row of connRows) {
    for (const id of [row.userLow, row.userHigh]) {
      if (wanted.has(id)) connCount.set(id, (connCount.get(id) ?? 0) + 1)
    }
  }
  const followerCount = new Map<string, number>()
  const followingCount = new Map<string, number>()
  for (const row of followRows) {
    if (wanted.has(row.followeeId)) followerCount.set(row.followeeId, (followerCount.get(row.followeeId) ?? 0) + 1)
    if (wanted.has(row.followerId)) followingCount.set(row.followerId, (followingCount.get(row.followerId) ?? 0) + 1)
  }

  const summaries = users.map((u) => {
    const id = u.id ?? ''
    const card = cardMap.get(id)
    const tags: string[] = []
    return {
      id,
      phoneMasked: u.phoneMasked ?? '',
      displayName: card?.displayName || u.displayName || '',
      createdAt: u.createdAt ?? '',
      tags,
      badges: cleanUserBadges(card?.badges),
      posts: postCount.get(id) ?? 0,
      connections: connCount.get(id) ?? 0,
      followers: followerCount.get(id) ?? 0,
      following: followingCount.get(id) ?? 0,
      lastActiveAt: u.action?.createdAt ?? null,
      action: u.action ?? null,
      petBreed: u.petBreed ?? null,
    }
  })
  return { users: summaries, ...paging, generatedAt }
}

export async function listAdminEvents(opts: {
  userId?: string
  type?: string
  limit?: number
}): Promise<AdminEventRow[]> {
  if (!mongoEnabled()) return []
  const db = await getDb()
  const filter: Record<string, unknown> = { path: productPath }
  if (opts.userId) filter.userId = opts.userId
  if (opts.type) filter.type = opts.type
  const rows = await db
    .collection<{
      id: string
      userId: string | null
      type: string
      path?: string
      meta?: Record<string, string | number | boolean>
      createdAt: string
    }>('analytics_events')
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(Math.min(200, Math.max(1, opts.limit ?? 100)))
    .toArray()
  const names = await nameMap(rows.map((r) => r.userId ?? '').filter(Boolean))
  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    userName: (r.userId && names.get(r.userId)?.name) || '',
    type: r.type,
    path: r.path ?? '',
    meta: r.meta ?? {},
    createdAt: r.createdAt,
  }))
}

export async function getAdminUserDetail(id: string): Promise<AdminUserDetail | null> {
  if (!mongoEnabled()) return null
  const db = await getDb()
  const user = await db
    .collection<UserRow>('users')
    .findOne({ id }, { projection: { id: 1, phoneMasked: 1, displayName: 1, createdAt: 1, _id: 0 } })
  if (!user) return null

  const card = await db.collection<CardRow>('user_cards').findOne({ userId: id })

  const [postAgg, connRows, followerRows, followingRows, posts, dmMessages, searches, automations, events, companion] =
    await Promise.all([
      db.collection('posts').countDocuments({ authorId: id, deletedAt: { $exists: false } }),
      db
        .collection<{ userLow: string; userHigh: string; createdAt: string }>('connections')
        .find({ $or: [{ userLow: id }, { userHigh: id }] })
        .toArray(),
      db
        .collection<{ followerId: string; createdAt: string }>('follows')
        .find({ followeeId: id })
        .toArray(),
      db
        .collection<{ followeeId: string; createdAt: string }>('follows')
        .find({ followerId: id })
        .toArray(),
      db
        .collection<{
          id: string
          type: string
          title?: string
          body?: string
          createdAt: string
          likeCount?: number
          commentCount?: number
        }>('posts')
        .find({ authorId: id, deletedAt: { $exists: false } })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray(),
      db.collection('dm_messages').countDocuments({ kind: 'direct', $or: [{ userLow: id }, { userHigh: id }] }),
      db.collection('searches').countDocuments({ userId: id }),
      db
        .collection<{
          id: string
          prompt?: string
          frequency?: string
          enabled?: boolean
          lastRunAt?: string
          lastError?: string
        }>('automation_tasks')
        .find({ userId: id, kind: 'user' })
        .sort({ createdAt: 1 })
        .limit(20)
        .toArray(),
      listAdminEvents({ userId: id, limit: 100 }),
      getAdminPet(id),
    ])

  const peerIds = [
    ...connRows.map((r) => (r.userLow === id ? r.userHigh : r.userLow)),
    ...followerRows.map((r) => r.followerId),
    ...followingRows.map((r) => r.followeeId),
  ]
  const names = await nameMap(peerIds)

  const tagItems: { category: string; tag: string; level: number; verified: boolean }[] = []

  return {
    id,
    phoneMasked: user.phoneMasked ?? '',
    displayName: card?.displayName || user.displayName || '',
    createdAt: user.createdAt ?? '',
    tags: tagItems.map((t) => t.tag),
    badges: cleanUserBadges(card?.badges),
    posts: postAgg,
    connections: connRows.length,
    followers: followerRows.length,
    following: followingRows.length,
    lastActiveAt: events[0]?.createdAt ?? null,
    action: events[0] ? { type: events[0].type, path: events[0].path, createdAt: events[0].createdAt } : null,
    petBreed: companion.beast ? 'starling' : companion.pet?.breed ?? null,
    pet: companion.pet ? { ...publicPet(companion.pet, companion.influence), beast: companion.beast } : null,
    wallet: companion.wallet,
    purchases: companion.purchases,
    influence: companion.influence,
    card: card
      ? {
          role: (card.bio ?? '').trim().slice(0, 48),
          bio: card.bio ?? '',
          region: [card.province, card.location].filter(Boolean).join(' · '),
          image: card.image ?? '',
          isPublicAccount: Boolean(card.isPublicAccount),
          tagItems,
        }
      : null,
    dmMessages,
    searches,
    connectionsList: connRows
      .map((r) => {
        const peer = r.userLow === id ? r.userHigh : r.userLow
        const info = names.get(peer)
        return { id: peer, name: info?.name ?? peer, role: info?.role ?? '', since: r.createdAt }
      })
      .sort((a, b) => b.since.localeCompare(a.since)),
    followersList: followerRows
      .map((r) => ({ id: r.followerId, name: names.get(r.followerId)?.name ?? r.followerId, since: r.createdAt }))
      .sort((a, b) => b.since.localeCompare(a.since)),
    followingList: followingRows
      .map((r) => ({ id: r.followeeId, name: names.get(r.followeeId)?.name ?? r.followeeId, since: r.createdAt }))
      .sort((a, b) => b.since.localeCompare(a.since)),
    postsList: posts.map((p) => ({
      id: p.id,
      type: p.type,
      title: p.title ?? '',
      excerpt: (p.body ?? '').replace(/\s+/g, ' ').slice(0, 80),
      createdAt: p.createdAt,
      likeCount: p.likeCount ?? 0,
      commentCount: p.commentCount ?? 0,
    })),
    automations: automations.map((t) => ({
      id: t.id,
      prompt: (t.prompt ?? '').slice(0, 80),
      frequency: t.frequency ?? '',
      enabled: Boolean(t.enabled),
      ...(t.lastRunAt ? { lastRunAt: t.lastRunAt } : {}),
      ...(t.lastError ? { lastError: t.lastError } : {}),
    })),
    events,
  }
}
