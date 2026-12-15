import { randomUUID } from 'node:crypto'
import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { appendPurchaseLedger, applyWalletDelta, getWalletBalance } from '@server/ecoin/wallet'

export type DailyTaskId = 'checkin' | 'publish' | 'play' | 'interact'
type DailyTaskDef = { id: DailyTaskId; title: string; description: string; reward: number; target: number }
export type DailyTaskView = DailyTaskDef & {
  progress: number
  completed: boolean
  claimed: boolean
}
export type DailyTasksResult = { dateKey: string; balance: number; tasks: DailyTaskView[] }

const DEFS: DailyTaskDef[] = [
  { id: 'checkin', title: '每日签到', description: '来 EgoHex 报个到', reward: 5, target: 1 },
  { id: 'publish', title: '发布一条内容', description: '写博客或发布一个小游戏', reward: 10, target: 1 },
  { id: 'play', title: '玩一局小游戏', description: '参加任意小游戏奖池', reward: 8, target: 1 },
  { id: 'interact', title: '互动一下', description: '给博客点赞或评论', reward: 5, target: 1 },
]

function dateKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function dayStartIso(key: string): string {
  return new Date(`${key}T00:00:00+08:00`).toISOString()
}

async function progressFor(userId: string, taskId: DailyTaskId, since: string): Promise<number> {
  if (taskId === 'checkin') return 1
  const db = await getDb()
  if (taskId === 'publish') {
    return db.collection('posts').countDocuments({ authorId: userId, createdAt: { $gte: since } })
  }
  if (taskId === 'play') {
    return db.collection('game_entries').countDocuments({ userId, joinedAt: { $gte: since } })
  }
  const [likes, comments] = await Promise.all([
    db.collection('post_likes').countDocuments({ userId, createdAt: { $gte: since } }),
    db.collection('post_comments').countDocuments({ authorId: userId, createdAt: { $gte: since } }),
  ])
  return likes + comments
}

export async function dailyTasks(userId: string): Promise<DailyTasksResult> {
  const key = dateKey()
  const since = dayStartIso(key)
  const db = await getDb()
  const [claims, balance] = await Promise.all([
    db.collection<{ taskId: string }>('daily_task_claims').find({ userId, dateKey: key }).toArray(),
    getWalletBalance(userId),
  ])
  const claimed = new Set(claims.map((c) => c.taskId))
  const tasks = await Promise.all(
    DEFS.map(async (def) => {
      const progress = Math.min(def.target, await progressFor(userId, def.id, since))
      return {
        ...def,
        progress,
        completed: progress >= def.target,
        claimed: claimed.has(def.id),
      }
    }),
  )
  return { dateKey: key, balance, tasks }
}

export async function claimDailyTask(userId: string, taskIdRaw: unknown): Promise<DailyTasksResult> {
  const def = DEFS.find((d) => d.id === taskIdRaw)
  if (!def) fail(400, '未知的每日任务')
  const key = dateKey()
  const since = dayStartIso(key)
  const progress = Math.min(def.target, await progressFor(userId, def.id, since))
  if (progress < def.target) fail(400, '任务还没完成')
  const db = await getDb()
  const claim = {
    id: randomUUID(),
    userId,
    dateKey: key,
    taskId: def.id,
    reward: def.reward,
    createdAt: new Date().toISOString(),
  }
  try {
    await db.collection('daily_task_claims').insertOne(claim)
  } catch (e) {
    if ((e as { code?: number }).code === 11000) fail(409, '这个任务今天已经领过了')
    throw e
  }
  try {
    await applyWalletDelta(userId, def.reward)
    await appendPurchaseLedger([
      {
        purchaseId: `daily:${key}:${def.id}`,
        userId,
        amount: def.reward,
        role: 'platform',
        kind: 'task_reward',
      },
    ])
  } catch (e) {
    await db.collection('daily_task_claims').deleteOne({ id: claim.id }).catch(() => {})
    fail(500, e instanceof Error ? e.message : '奖励发放失败')
  }
  return dailyTasks(userId)
}
