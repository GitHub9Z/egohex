import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { CHESTS, reward, type TaskReward, type SparkEntry } from '@/lib/starRewards'
export type TaskLedger = {
  _id: string
  pending?: Record<string, TaskReward>
  notices?: Record<string, TaskReward>
  chests?: Record<string, Record<string, number>>
  collected?: Record<string, SparkEntry>
  runBest?: number
  achievements?: Record<string, number>
  invitedPeers?: string[]
  interest?: { at: number; daily: number; accrued: number; version: number }
  interestUnits?: number
  interestEntries?: SparkEntry[]
  treasureUnits?: number
  treasureEntries?: SparkEntry[]
  runUnits?: number
  flights?: Record<string, SparkEntry>
}
// Completion and reservation are one write. Old grants with no reservation
// have already been paid. Reconciliation must never reopen them.
export function reserve(task: TaskReward, condition: unknown, notify = true) {
  const fields: Record<string, unknown> = {}
  for (const group of notify ? ['pending', 'notices'] : ['pending']) {
    const path = group + '.' + task.key
    fields[path] = { $cond: [condition, task, { $ifNull: ['$' + path, '$$REMOVE'] }] }
  }
  return fields
}
export function complete(path: string, task: TaskReward, value: unknown = task.amount, notify = true) {
  return {
    [path]: { $ifNull: ['$' + path, value] },
    ...reserve(task, { $eq: [{ $type: '$' + path }, 'missing'] }, notify),
  }
}
export function chestStage(date: string) {
  const fields: Record<string, unknown> = {}
  const count = { $size: { $objectToArray: { $ifNull: ['$missions.' + date, {}] } } }
  CHESTS.forEach((amount, i) => {
    const path = 'chests.' + date + '.' + (i + 1)
    const reached = { $gte: [count, i + 1] }
    fields[path] = {
      $cond: [reached, { $ifNull: ['$' + path, amount] }, { $ifNull: ['$' + path, '$$REMOVE'] }],
    }
    Object.assign(
      fields,
      reserve(
        reward('chest', amount, date, String(i + 1)),
        { $and: [reached, { $eq: [{ $type: '$' + path }, 'missing'] }] },
        false,
      ),
    )
  })
  return { $set: fields }
}
async function tasks() {
  return (await getDb()).collection<TaskLedger>('star_progress')
}
export async function takeNotices(userId: string) {
  const doc = await (
    await tasks()
  ).findOneAndUpdate(
    { _id: userId, notices: { $exists: true } },
    { $unset: { notices: 1 } },
    { returnDocument: 'before', projection: { notices: 1 } },
  )
  return Object.values(doc?.notices ?? {})
}
export async function claimTask(userId: string, key: unknown, now = new Date()) {
  if (typeof key !== 'string' || !/^[a-z][a-z0-9_-]{0,99}$/.test(key)) fail(400, '无效任务')
  const path = 'pending.' + key
  const row = await (
    await tasks()
  ).findOneAndUpdate(
    { _id: userId, [path + '.amount']: { $gt: 0 } },
    [
      {
        $set: {
          ['collected.' + key]: {
            title: '$' + path + '.title',
            amount: '$' + path + '.amount',
            at: now.toISOString(),
          },
        },
      },
      { $unset: [path, 'notices.' + key] },
    ],
    { returnDocument: 'after', projection: { ['collected.' + key]: 1 } },
  )
  if (!row?.collected?.[key]) fail(409, '任务未完成或已领取')
  return row.collected[key]
}
