import type { Db } from 'mongodb'
import { getDb, mongoEnabled, pingMongo } from '@server/db/mongo'
import type { AdminDay, AdminOverview } from '@/types/admin'
import { DAY, dayAt, midnight, productPath, recentActive, registered, trackedUser, visibleEvent } from './activity'
export type { AdminOverview } from '@/types/admin'

/** 北京时间自然日。按天去重活跃用户，空白日补零，今日卡片也读同一组数据。 */
export async function adminDaily(db: Db, now: Date): Promise<AdminDay[]> {
  const dates = Array.from({ length: 30 }, (_, i) => dayAt(now.getTime() - (29 - i) * DAY))
  const createdAt = { $gte: midnight(dates[0]), $lte: now.toISOString() }
  const day = { $dateToString: { date: { $toDate: '$createdAt' }, format: '%Y-%m-%d', timezone: 'Asia/Shanghai' } }
  const counts = async (collection: string, filter: object, unique = false) => {
    const records = await db.collection(collection).aggregate<{ _id: string; n: number }>([
      { $match: { ...filter, createdAt } },
      ...(unique ? [
        // 同一账号 30 天只关联一次用户表，按自然日贡献一次活跃。
        { $group: { _id: '$userId', dates: { $addToSet: day } } },
        ...registered('_id'),
        { $unwind: '$dates' },
      ] : []),
      { $group: { _id: unique ? '$dates' : day, n: { $sum: 1 } } },
    ]).toArray()
    return new Map(records.map(r => [r._id, r.n]))
  }
  const [registrations, active, posts, messages] = await Promise.all([
    counts('users', {}), counts('analytics_events', { userId: trackedUser, ...visibleEvent }, true),
    counts('posts', { deletedAt: { $exists: false } }), counts('dm_messages', { kind: 'direct' }),
  ])
  return dates.map(date => ({
    date, registrations: registrations.get(date) ?? 0, activeUsers: active.get(date) ?? 0,
    posts: posts.get(date) ?? 0, dmMessages: messages.get(date) ?? 0,
  }))
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const generatedAt = new Date().toISOString()
  if (!mongoEnabled()) {
    return {
      generatedAt,
      mongo: 'disabled',
      counts: {
        users: 0,
        userCards: 0,
        connections: 0,
        dmMessages: 0,
        searches: 0,
        publicAccounts: 0,
        syntheticRuntime: 0,
      },
      daily: [],
      recentActive: [],
      activeLast24Hours: 0,
      recentUsers: [],
      recentSearches: [],
      today: { registrations: 0, activeUsers: 0, posts: 0, dmMessages: 0, events: 0, topPaths: [] },
    }
  }

  const mongoUp = await pingMongo()
  const db = await getDb()

  const [
    users,
    userCards,
    connections,
    dmMessages,
    searches,
    publicAccounts,
    syntheticRuntime,
  ] = await Promise.all([
    db.collection('users').countDocuments(),
    db.collection('user_cards').countDocuments(),
    db.collection('connections').countDocuments(),
    db.collection('dm_messages').countDocuments({ kind: 'direct' }),
    db.collection('searches').countDocuments(),
    db.collection('user_cards').countDocuments({ isPublicAccount: true }),
    db.collection('user_cards').countDocuments({ syntheticSearchFingerprint: { $exists: true, $ne: '' } }),
  ])

  const recentUserRows = await db
    .collection<{
      id?: string
      phoneMasked?: string
      displayName?: string
      createdAt?: string
    }>('users')
    .find({})
    .sort({ createdAt: -1 })
    .limit(12)
    .project({ id: 1, phoneMasked: 1, displayName: 1, createdAt: 1, _id: 0 })
    .toArray()

  const recentUsers = recentUserRows.map((u) => ({
    id: u.id ?? '',
    phoneMasked: u.phoneMasked ?? '',
    displayName: u.displayName ?? '',
    createdAt: u.createdAt ?? '',
  }))

  const recentSearchRows = await db
    .collection<{
      query?: string
      userId?: string | null
      matchedIds?: string[]
      createdAt?: string
    }>('searches')
    .find({})
    .sort({ createdAt: -1 })
    .limit(12)
    .toArray()

  const recentSearches = recentSearchRows.map((s) => ({
    query: (s.query ?? '').slice(0, 120),
    userId: s.userId ?? null,
    matchedCount: Array.isArray(s.matchedIds) ? s.matchedIds.length : 0,
    createdAt: s.createdAt ?? '',
  }))

  const now = new Date(generatedAt)
  const since = midnight(dayAt(now.getTime()))
  const todayStart = { $gte: since, $lte: generatedAt }
  const [daily, active, eventsToday, pathAgg] = await Promise.all([
    adminDaily(db, now),
    recentActive(db, now),
    db.collection('analytics_events').countDocuments({ createdAt: todayStart, ...visibleEvent }),
    db
      .collection('analytics_events')
      .aggregate<{ _id: string; views: number }>([
        { $match: { createdAt: todayStart, type: 'pageview', path: { ...productPath, $type: 'string', $ne: '' } } },
        { $group: { _id: '$path', views: { $sum: 1 } } },
        { $sort: { views: -1 } },
        { $limit: 8 },
      ])
      .toArray(),
  ])

  const current = daily.at(-1)!
  return {
    daily,
    generatedAt,
    mongo: mongoUp ? 'up' : 'down',
    counts: {
      users,
      userCards,
      connections,
      dmMessages,
      searches,
      publicAccounts,
      syntheticRuntime,
    },
    recentActive: active.users,
    activeLast24Hours: active.total,
    recentUsers,
    recentSearches,
    today: {
      registrations: current.registrations,
      activeUsers: current.activeUsers,
      posts: current.posts,
      dmMessages: current.dmMessages,
      events: eventsToday,
      topPaths: pathAgg.map((r) => ({ path: r._id, views: r.views })),
    },
  }
}
