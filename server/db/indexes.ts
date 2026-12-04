import type { Db } from 'mongodb'

export async function ensureDbIndexes(db: Db) {
  await db.collection('users').createIndex({ phone: 1 }, { unique: true })
  await db.collection('sessions').createIndex({ token: 1 }, { unique: true })
  await db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('otp_codes').createIndex({ phone: 1 }, { unique: true })
  await db.collection('otp_codes').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('user_cards').createIndex({ userId: 1 }, { unique: true })
  await db.collection('user_cards').createIndex({ isPublicAccount: 1 })
  await db.collection('user_cards').createIndex({ isAiPersona: 1 })
  await db.collection('searches').createIndex({ userId: 1, createdAt: -1 })
  await db.collection('invites').createIndex({ token: 1 }, { unique: true })
  await db.collection('connections').createIndex({ userLow: 1, userHigh: 1 }, { unique: true })
  await db.collection('connections').createIndex({ userLow: 1 })
  await db.collection('connections').createIndex({ userHigh: 1 })
  await db.collection('dm_messages').createIndex({ userLow: 1, userHigh: 1, createdAt: -1 })
  await db.collection('dm_messages').createIndex({ createdAt: -1 })
  await db.collection('dm_reads').createIndex({ userId: 1, peerId: 1 }, { unique: true })
  await db.collection('ecoin_wallets').createIndex({ userId: 1 }, { unique: true })
  await db.collection('network_purchases').createIndex({ buyerId: 1, createdAt: -1 })
  await db.collection('ecoin_ledger').createIndex({ userId: 1, createdAt: -1 })
  await db.collection('synthetic_persona_cache').createIndex({ searcherId: 1, fingerprint: 1, createdAt: -1 })
}