import type { Db } from 'mongodb'

export async function ensureDbIndexes(db: Db) {
  await db.collection('users').createIndex({ phone: 1 }, { unique: true })
  await db.collection('sessions').createIndex({ token: 1 }, { unique: true })
  await db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('otp_codes').createIndex({ phone: 1 }, { unique: true })
  await db.collection('otp_codes').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('user_cards').createIndex({ userId: 1 }, { unique: true })
  await db.collection('searches').createIndex({ userId: 1, createdAt: -1 })
  await db.collection('invites').createIndex({ token: 1 }, { unique: true })
  await db.collection('connections').createIndex({ userLow: 1, userHigh: 1 }, { unique: true })
  await db.collection('connections').createIndex({ userLow: 1 })
  await db.collection('connections').createIndex({ userHigh: 1 })
}