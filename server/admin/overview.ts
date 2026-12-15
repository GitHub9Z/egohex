import { getDb, mongoEnabled, pingMongo } from '@server/db/mongo'

export type AdminOverview = {
  generatedAt: string
  mongo: 'up' | 'down' | 'disabled'
  counts: {
    users: number
    userCards: number
    connections: number
    dmMessages: number
    searches: number
    networkPurchases: number
    publicAccounts: number
    aiPersonas: number
    syntheticRuntime: number
    ecoinWallets: number
  }
  ecoin: {
    totalBalance: number
    platformWallet: number
  }
  recentUsers: {
    id: string
    phoneMasked: string
    displayName: string
    createdAt: string
  }[]
  recentSearches: {
    query: string
    userId: string | null
    matchedCount: number
    createdAt: string
  }[]
  today: {
    registrations: number
    activeUsers: number
    posts: number
    dmMessages: number
    events: number
    topPaths: { path: string; views: number }[]
  }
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
        networkPurchases: 0,
        publicAccounts: 0,
        aiPersonas: 0,
        syntheticRuntime: 0,
        ecoinWallets: 0,
      },
      ecoin: { totalBalance: 0, platformWallet: 0 },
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
    networkPurchases,
    publicAccounts,
    aiPersonas,
    syntheticRuntime,
    ecoinWallets,
  ] = await Promise.all([
    db.collection('users').countDocuments(),
    db.collection('user_cards').countDocuments(),
    db.collection('connections').countDocuments(),
    db.collection('dm_messages').countDocuments({ kind: 'direct' }),
    db.collection('searches').countDocuments(),
    db.collection('network_purchases').countDocuments(),
    db.collection('user_cards').countDocuments({ isPublicAccount: true }),
    db.collection('user_cards').countDocuments({ isAiPersona: true }),
    db.collection('user_cards').countDocuments({ syntheticSearchFingerprint: { $exists: true, $ne: '' } }),
    db.collection('ecoin_wallets').countDocuments(),
  ])

  const walletRows = await db
    .collection<{ userId: string; balance: number }>('ecoin_wallets')
    .find({})
    .toArray()
  let totalBalance = 0
  let platformWallet = 0
  for (const w of walletRows) {
    const bal = Number(w.balance) || 0
    totalBalance += bal
    if (w.userId === '__egohex_platform__') platformWallet = bal
  }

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

  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const since = start.toISOString()
  const todayStart = { $gte: since }
  const [registrationsToday, postsToday, dmsToday, eventsToday, activeAgg, pathAgg] = await Promise.all([
    db.collection('users').countDocuments({ createdAt: todayStart }),
    db.collection('posts').countDocuments({ createdAt: todayStart, deletedAt: { $exists: false } }),
    db.collection('dm_messages').countDocuments({ kind: 'direct', createdAt: todayStart }),
    db.collection('analytics_events').countDocuments({ createdAt: todayStart }),
    db
      .collection('analytics_events')
      .aggregate<{ _id: string }>([
        { $match: { createdAt: todayStart, userId: { $ne: null } } },
        { $group: { _id: '$userId' } },
      ])
      .toArray(),
    db
      .collection('analytics_events')
      .aggregate<{ _id: string; views: number }>([
        { $match: { createdAt: todayStart, type: 'pageview', path: { $ne: '' } } },
        { $group: { _id: '$path', views: { $sum: 1 } } },
        { $sort: { views: -1 } },
        { $limit: 8 },
      ])
      .toArray(),
  ])

  return {
    generatedAt,
    mongo: mongoUp ? 'up' : 'down',
    counts: {
      users,
      userCards,
      connections,
      dmMessages,
      searches,
      networkPurchases,
      publicAccounts,
      aiPersonas,
      syntheticRuntime,
      ecoinWallets,
    },
    ecoin: { totalBalance, platformWallet },
    recentUsers,
    recentSearches,
    today: {
      registrations: registrationsToday,
      activeUsers: activeAgg.length,
      posts: postsToday,
      dmMessages: dmsToday,
      events: eventsToday,
      topPaths: pathAgg.map((r) => ({ path: r._id, views: r.views })),
    },
  }
}