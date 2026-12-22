import { createHash, randomBytes } from 'node:crypto'
import type { Db } from 'mongodb'
import { fail } from '@server/errors'

export type Gift = { sparks: number; influence: number }
type Code = Gift & {
  _id: string
  createdAt: Date
  expiresAt: Date
  suffix: string
  redeemedBy?: string
  redeemedAt?: Date
}
const codes = (db: Db) => db.collection<Code>('reward_codes')
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
function quantity(x: unknown, min: number, max: number) {
  if (typeof x !== 'number' || !Number.isSafeInteger(x) || x < min || x > max)
    fail(400, '请检查奖励、数量和有效期')
  return x
}
export async function issueCodes(
  db: Db,
  input: Partial<Record<'sparks' | 'influence' | 'count' | 'days', unknown>>,
  now = new Date(),
) {
  const sparks = quantity(input?.sparks, 0, 1000),
    influence = quantity(input?.influence, 0, 1000)
  if (!sparks && !influence) fail(400, '请至少设置一种奖励')
  const count = quantity(input?.count, 1, 100),
    days = quantity(input?.days, 1, 365)
  const expiresAt = new Date(+now + days * 86400000)
  const batch = Array.from({ length: count }, () => randomBytes(12).toString('hex').toUpperCase())
  await codes(db).insertMany(
    batch.map((code) => ({
      _id: digest(code),
      suffix: code.slice(-6),
      createdAt: now,
      expiresAt,
      sparks,
      influence,
    })),
  )
  return {
    codes: batch.map((code) => code.match(/.{6}/g)!.join('-')),
    expiresAt: expiresAt.toISOString(),
    sparks,
    influence,
  }
}

// The redeemed document itself is the ledger entry for both balances.
// Claim and credit are one conditional write even on standalone MongoDB.
export async function redeemCode(db: Db, userId: string, raw: unknown, now = new Date()): Promise<Gift> {
  const value = typeof raw === 'string' && raw.length < 80 ? raw.toUpperCase().replace(/[\s-]/g, '') : ''
  if (!/^[A-F0-9]{24}$/.test(value)) fail(400, '请检查兑换码格式')
  const doc = await codes(db).findOneAndUpdate(
    { _id: digest(value), expiresAt: { $gt: now }, redeemedBy: { $exists: false } },
    { $set: { redeemedBy: userId, redeemedAt: now } },
    { returnDocument: 'after' },
  )
  if (!doc) fail(409, '兑换码无效、已使用或已过期')
  return { sparks: doc.sparks, influence: doc.influence }
}
export async function redeemedGifts(db: Db, userId: string) {
  return codes(db)
    .find({ redeemedBy: userId }, { projection: { _id: 0, sparks: 1, influence: 1, redeemedAt: 1 } })
    .toArray()
}
export async function recentCodes(db: Db) {
  return codes(db)
    .find(
      {},
      { projection: { _id: 0, suffix: 1, createdAt: 1, expiresAt: 1, redeemedAt: 1, sparks: 1, influence: 1 } },
    )
    .sort({ createdAt: -1 })
    .limit(30)
    .toArray()
}
