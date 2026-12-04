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
    db.collection('dm_messages').countDocuments(),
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
  }
}