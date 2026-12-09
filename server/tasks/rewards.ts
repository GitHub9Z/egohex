import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { appendPurchaseLedger, applyWalletDelta } from '@server/ecoin/wallet'

export type TaskId = 'checkin' | 'profile' | 'first_post'

type TaskDef = { id: TaskId; reward: number; period: 'daily' | 'once' }

const TASKS: TaskDef[] = [
  { id: 'checkin', reward: 20, period: 'daily' },
  { id: 'profile', reward: 200, period: 'once' },
  { id: 'first_post', reward: 300, period: 'once' },
]

export type TaskStatus = {
  id: TaskId
  reward: number
  claimed: boolean
  eligible: boolean
}

function todayKey(): string {
  return new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)
}

function periodKey(task: TaskDef): string {
  return task.period === 'daily' ? todayKey() : 'once'
}

let indexReady: Promise<unknown> | null = null

async function claimsCol() {
  const db = await getDb()
  const col = db.collection<{ userId: string; taskId: TaskId; period: string; createdAt: string }>('task_claims')
  indexReady ??= col.createIndex({ userId: 1, taskId: 1, period: 1 }, { unique: true })
  await indexReady
  return col
}

async function isEligible(userId: string, task: TaskDef): Promise<boolean> {
  if (task.id === 'checkin') return true
  const db = await getDb()
  if (task.id === 'profile') {
    const card = await db.collection('user_cards').findOne({ userId })
    return Boolean(card && String(card.role ?? '').trim() && String(card.bio ?? '').trim())
  }
  if (task.id === 'first_post') {
    const n = await db.collection('posts').countDocuments({ authorId: userId, deletedAt: { $exists: false } })
    return n > 0
  }
  return false
}

export async function listTaskStatus(userId: string): Promise<TaskStatus[]> {
  if (!mongoEnabled()) return TASKS.map((t) => ({ id: t.id, reward: t.reward, claimed: false, eligible: false }))
  const col = await claimsCol()
  const claimedRows = await col.find({ userId }).toArray()
  const claimedKeys = new Set(claimedRows.map((r) => `${r.taskId}:${r.period}`))
  const out: TaskStatus[] = []
  for (const task of TASKS) {
    out.push({
      id: task.id,
      reward: task.reward,
      claimed: claimedKeys.has(`${task.id}:${periodKey(task)}`),
      eligible: await isEligible(userId, task),
    })
  }
  return out
}

export async function claimTask(userId: string, taskId: TaskId): Promise<{ reward: number; balance: number }> {
  const task = TASKS.find((t) => t.id === taskId)
  if (!task) throw new Error('任务不存在')
  if (!mongoEnabled()) throw new Error('当前环境不支持领取奖励')
  if (!(await isEligible(userId, task))) throw new Error('任务条件尚未完成')
  const col = await claimsCol()
  const claimId = randomUUID()
  const period = periodKey(task)
  try {
    await col.insertOne({ userId, taskId, period, createdAt: new Date().toISOString() })
  } catch (e) {
    if ((e as { code?: number }).code === 11000) throw new Error('今天已领取过')
    throw e
  }
  const balance = await applyWalletDelta(userId, task.reward)
  await appendPurchaseLedger([
    { purchaseId: claimId, userId, amount: task.reward, role: 'platform', kind: 'task_reward' },
  ])
  return { reward: task.reward, balance }
}
