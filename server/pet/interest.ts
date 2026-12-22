import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { dailyInterestUnits, DAY_MS, INTEREST_CAP, type Interest, type SparkEntry } from '@/lib/starRewards'
import type { TaskLedger } from './tasks'

type Balance = NonNullable<TaskLedger['interest']>
// Keep fractions below 0.0001 in unit-milliseconds. The cap is applied before
// each claim, so time spent at capacity cannot be redeemed a second time.
function accrued(balance: Balance, now: number) {
  return Math.min(
    INTEREST_CAP * 10000 * DAY_MS,
    balance.accrued + Math.max(0, now - balance.at) * balance.daily,
  )
}

export async function interestView(
  userId: string,
  influence: number,
  now: Date,
  previous?: Balance,
): Promise<Interest> {
  const daily = dailyInterestUnits(influence)
  let balance = previous
  if (!balance || (balance.daily !== daily && +now >= balance.at)) {
    const col = (await getDb()).collection<TaskLedger>('star_progress')
    const changed: Balance = {
      at: +now,
      daily,
      accrued: balance ? accrued(balance, +now) : 0,
      version: (balance?.version ?? 0) + 1,
    }
    if (!balance) {
      await col.updateOne({ _id: userId }, { $setOnInsert: { _id: userId } }, { upsert: true })
    }
    const saved = await col.findOneAndUpdate(
      { _id: userId, 'interest.version': balance?.version ?? { $exists: false } },
      { $set: { interest: changed } },
      { returnDocument: 'after', projection: { interest: 1 } },
    )
    balance = saved?.interest ?? (await col.findOne({ _id: userId }, { projection: { interest: 1 } }))?.interest
    if (!balance) fail(409, '收益已更新，请刷新')
  }
  return {
    amount: Math.floor(accrued(balance, +now) / DAY_MS) / 10000,
    perDay: balance.daily / 10000,
    version: balance.version,
    influence,
  }
}

export async function claimInterest(userId: string, version: unknown, now = new Date()): Promise<SparkEntry> {
  if (typeof version !== 'number' || !Number.isSafeInteger(version)) fail(400, '无效的收益版本')
  const col = (await getDb()).collection<TaskLedger>('star_progress')
  const filter = { _id: userId, 'interest.version': version }
  const balance = (await col.findOne(filter, { projection: { interest: 1 } }))?.interest
  if (!balance) fail(409, '收益已更新，请刷新')
  const value = accrued(balance, +now)
  const units = Math.floor(value / DAY_MS)
  if (!units || +now < balance.at) fail(409, '火花正在积攒')
  const entry = { title: '影响力利息', amount: units / 10000, at: now.toISOString() }
  const saved = await col.updateOne(filter, {
    $set: { 'interest.at': +now, 'interest.accrued': value - units * DAY_MS },
    $inc: { 'interest.version': 1, interestUnits: units },
    $push: { interestEntries: { $each: [entry], $slice: -100 } },
  })
  if (!saved.matchedCount) fail(409, '这笔利息已领取')
  return entry
}
