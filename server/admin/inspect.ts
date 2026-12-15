import { getDb, mongoEnabled } from '@server/db/mongo'
import { listLedger } from '@server/ecoin/ledgerView'
import type { LedgerItem } from '@/types/profileView'

export type AdminUserSummary = {
  id: string
  phoneMasked: string
  displayName: string
  createdAt: string
  isAiPersona: boolean
  tags: string[]
  posts: number
  connections: number
  followers: number
  following: number
  balance: number
  lastActiveAt: string | null
}

export type AdminUserDetail = AdminUserSummary & {
  card: {
    role: string
    bio: string
    region: string
    image: string
    isPublicAccount: boolean
    tagItems: { category: string; tag: string; level: number; verified: boolean }[]
  } | null
  dmMessages: number
  purchases: number
  searches: number
  connectionsList: { id: string; name: string; role: string; since: string }[]
  followersList: { id: string; name: string; since: string }[]
  followingList: { id: string; name: string; since: string }[]
  postsList: {
    id: string
    type: string
    title: string
    excerpt: string
    createdAt: string
    likeCount: number
    commentCount: number
  }[]
  ledger: LedgerItem[]
  automations: {
    id: string
    prompt: string
    frequency: string
    enabled: boolean
    lastRunAt?: string
    lastError?: string
  }[]
  events: AdminEventRow[]
}

export type AdminEventRow = {
  id: string
  userId: string | null
  userName: string
  type: string
  path: string
  meta: Record<string, string | number | boolean>
  createdAt: string
}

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
  isAiPersona?: boolean
  isPublicAccount?: boolean
  tagGroups?: Record<string, string[]>
  tagMeta?: Record<string, { level?: number; source?: string }>
}

function escapeRegex(q: string) {
  return q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function nameMap(ids: string[]): Promise<Map<string, { name: string; role: string }>> {
  const db = await getDb()
  const unique = [...new Set(ids.filter(Boolean))]
  if (!unique.length) return new Map()
  const rows = await db
    .collection<CardRow>('user_cards')
    .find({ userId: { $in: unique } })
    .project({ userId: 1, displayName: 1, role: 1, _id: 0 })
    .toArray()
  const map = new Map(rows.map((r) => [r.userId, { name: r.displayName ?? '', role: r.role ?? '' }]))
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
  if (!mongoEnabled()) return []
  const db = await getDb()
  const query = q.trim().slice(0, 40)
  const filter = query
    ? {
        $or: [
          { displayName: { $regex: escapeRegex(query), $options: 'i' } },
          { phoneMasked: { $regex: escapeRegex(query.replace(/\s/g, '')) } },
        ],
      }
    : {}
  const users = await db
    .collection<UserRow>('users')
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(Math.min(100, Math.max(1, limit)))
    .project({ id: 1, phoneMasked: 1, displayName: 1, createdAt: 1, _id: 0 })
    .toArray()
  const ids = users.map((u) => u.id).filter((x): x is string => Boolean(x))
  if (!ids.length) return []

  const [cards, wallets, postAgg, connRows, followRows, eventAgg] = await Promise.all([
    db
      .collection<CardRow>('user_cards')
      .find({ userId: { $in: ids } })
      .project({ userId: 1, displayName: 1, isAiPersona: 1, tagGroups: 1, _id: 0 })
      .toArray(),
    db
      .collection<{ userId: string; balance: number }>('ecoin_wallets')
      .find({ userId: { $in: ids } })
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
    db
      .collection<{ userId: string | null; createdAt: string }>('analytics_events')
      .aggregate<{ _id: string; last: string }>([
        { $match: { userId: { $in: ids } } },
        { $group: { _id: '$userId', last: { $max: '$createdAt' } } },
      ])
      .toArray(),
  ])

  const cardMap = new Map(cards.map((c) => [c.userId, c]))
  const walletMap = new Map(wallets.map((w) => [w.userId, Number(w.balance) || 0]))
  const postCount = new Map(postAgg.map((r) => [r._id, r.n]))
  const lastActive = new Map(eventAgg.map((r) => [r._id, r.last]))
  const connCount = new Map<string, number>()
  for (const row of connRows) {
    for (const id of ids) {
      if (row.userLow === id || row.userHigh === id) connCount.set(id, (connCount.get(id) ?? 0) + 1)
    }
  }
  const followerCount = new Map<string, number>()
  const followingCount = new Map<string, number>()
  for (const row of followRows) {
    if (ids.includes(row.followeeId)) followerCount.set(row.followeeId, (followerCount.get(row.followeeId) ?? 0) + 1)
    if (ids.includes(row.followerId)) followingCount.set(row.followerId, (followingCount.get(row.followerId) ?? 0) + 1)
  }

  return users.map((u) => {
    const id = u.id ?? ''
    const card = cardMap.get(id)
    const tags = card?.tagGroups
      ? (Object.values(card.tagGroups).flat() as string[]).slice(0, 8)
      : []
    return {
      id,
      phoneMasked: u.phoneMasked ?? '',
      displayName: card?.displayName || u.displayName || '',
      createdAt: u.createdAt ?? '',
      isAiPersona: Boolean(card?.isAiPersona),
      tags,
      posts: postCount.get(id) ?? 0,
      connections: connCount.get(id) ?? 0,
      followers: followerCount.get(id) ?? 0,
      following: followingCount.get(id) ?? 0,
      balance: walletMap.get(id) ?? 0,
      lastActiveAt: lastActive.get(id) ?? null,
    }
  })
}

export async function listAdminEvents(opts: {
  userId?: string
  type?: string
  limit?: number
}): Promise<AdminEventRow[]> {
  if (!mongoEnabled()) return []
  const db = await getDb()
  const filter: Record<string, unknown> = {}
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
  const wallet = await db
    .collection<{ userId: string; balance: number }>('ecoin_wallets')
    .findOne({ userId: id })

  const [postAgg, connRows, followerRows, followingRows, posts, ledger, dmMessages, purchases, searches, automations, events] =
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
      listLedger(id, 30).catch(() => [] as LedgerItem[]),
      db.collection('dm_messages').countDocuments({ kind: 'direct', $or: [{ userLow: id }, { userHigh: id }] }),
      db.collection('network_purchases').countDocuments({ $or: [{ buyerId: id }, { targetUserId: id }] }),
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
    ])

  const peerIds = [
    ...connRows.map((r) => (r.userLow === id ? r.userHigh : r.userLow)),
    ...followerRows.map((r) => r.followerId),
    ...followingRows.map((r) => r.followeeId),
  ]
  const names = await nameMap(peerIds)

  const tagItems = card?.tagGroups
    ? Object.entries(card.tagGroups).flatMap(([category, tags]) =>
        (tags ?? []).map((tag) => {
          const meta = card.tagMeta?.[`${category}:${tag}`]
          return {
            category,
            tag,
            level: meta?.level ?? 1,
            verified: meta?.source === 'verified',
          }
        }),
      )
    : []

  return {
    id,
    phoneMasked: user.phoneMasked ?? '',
    displayName: card?.displayName || user.displayName || '',
    createdAt: user.createdAt ?? '',
    isAiPersona: Boolean(card?.isAiPersona),
    tags: tagItems.map((t) => t.tag),
    posts: postAgg,
    connections: connRows.length,
    followers: followerRows.length,
    following: followingRows.length,
    balance: Number(wallet?.balance) || 0,
    lastActiveAt: events[0]?.createdAt ?? null,
    card: card
      ? {
          role: card.role ?? '',
          bio: card.bio ?? '',
          region: [card.province, card.location].filter(Boolean).join(' · '),
          image: card.image ?? '',
          isPublicAccount: Boolean(card.isPublicAccount),
          tagItems,
        }
      : null,
    dmMessages,
    purchases,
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
    ledger,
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
