import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { fail } from '@server/http'

export type IndustryTaskId = 'checkin' | 'read' | 'like' | 'comment' | 'share' | 'invite' | 'post'
export type IndustryTask = {
  id: IndustryTaskId
  title: string
  description: string
  reward: number
  target: number
  progress: number
  completed: boolean
  claimed: boolean
}
export type IndustryTasks = {
  dateKey: string
  streak: number
  tasks: IndustryTask[]
  bonus: number
}

type ClaimDoc = {
  id: string
  userId: string
  dateKey: string
  taskId: IndustryTaskId
  reward: number
  createdAt: string
}

const DEFS: Omit<IndustryTask, 'progress' | 'completed' | 'claimed'>[] = [
  { id: 'checkin', title: '今日报到', description: '打开职业体检，保持关注', reward: 1, target: 1 },
  { id: 'read', title: '读 3 篇本行业内容', description: '有效阅读或点赞，形成自己的判断', reward: 2, target: 3 },
  { id: 'like', title: '给 2 篇同行文章点赞', description: '认可同行的价值，也留下你的行业位置', reward: 2, target: 2 },
  { id: 'comment', title: '评论 1 篇行业文章', description: '留下具体判断，而不是只点赞', reward: 3, target: 1 },
  { id: 'share', title: '分享 1 篇行业内容', description: '把有价值的信息带给同行', reward: 2, target: 1 },
  { id: 'invite', title: '邀请 1 位同行', description: '邀请同行业的人加入 EgoHex', reward: 5, target: 1 },
  { id: 'post', title: '发布 1 条行业见解', description: '原创观点比转发更能建立影响力', reward: 6, target: 1 },
]

const DAY_MS = 86_400_000

function dateKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

async function collections() {
  const db = await getDb()
  return {
    events: db.collection<{ userId: string; type: string; dayKey: string }>('career_events'),
    claims: db.collection<ClaimDoc>('career_task_claims'),
  }
}

function eventCount(rows: { type: string }[], id: IndustryTaskId): number {
  if (id === 'checkin') return 1
  if (id === 'read') return rows.filter((row) => row.type === 'read').length
  if (id === 'like') return rows.filter((row) => row.type === 'like').length
  if (id === 'comment') return rows.filter((row) => row.type === 'comment').length
  if (id === 'share') return rows.filter((row) => row.type === 'share').length
  if (id === 'invite') return rows.filter((row) => row.type === 'invite').length
  return rows.filter((row) => row.type === 'post' || row.type === 'medium_post' || row.type === 'similar_post').length
}

export async function industryTasks(userId: string): Promise<IndustryTasks> {
  const key = dateKey()
  if (!mongoEnabled()) return { dateKey: key, streak: 0, bonus: 0, tasks: DEFS.map((d) => ({ ...d, progress: 0, completed: false, claimed: false })) }
  const { events, claims } = await collections()
  const [rows, todayClaims, allClaimRows] = await Promise.all([
    events.find({ userId, dayKey: key }).toArray(),
    claims.find({ userId, dateKey: key }).toArray(),
    claims.find({ userId, createdAt: { $gte: new Date(Date.now() - 30 * DAY_MS).toISOString() } }).toArray(),
  ])
  const claimed = new Set(todayClaims.map((row) => row.taskId))
  const tasks = DEFS.map((def) => {
    const progress = Math.min(def.target, eventCount(rows, def.id))
    return {
      ...def,
      progress,
      completed: progress >= def.target,
      claimed: claimed.has(def.id),
    }
  })
  const days = new Set<string>([
    ...rows.map((row) => row.dayKey),
    ...todayClaims.map((row) => row.dateKey),
  ])
  const extra = await events.find({ userId, dayKey: { $gte: new Date(Date.now() - 60 * DAY_MS).toISOString() } }).project<{ dayKey: string }>({ dayKey: 1 }).toArray()
  for (const row of extra) days.add(row.dayKey)
  let streak = 0
  const cursor = new Date()
  for (let i = 0; i < 61; i++) {
    const k = dateKey(cursor)
    if (!days.has(k)) break
    streak += 1
    cursor.setTime(cursor.getTime() - DAY_MS)
  }
  return {
    dateKey: key,
    streak,
    bonus: Math.min(20, allClaimRows.reduce((sum, row) => sum + row.reward, 0)),
    tasks,
  }
}

export async function claimIndustryTask(userId: string, taskIdRaw: unknown): Promise<IndustryTasks> {
  const def = DEFS.find((item) => item.id === taskIdRaw)
  if (!def) fail(400, '未知的任务')
  const current = await industryTasks(userId)
  const task = current.tasks.find((item) => item.id === def.id)
  if (!task?.completed) fail(400, '任务还没完成')
  if (task.claimed) return current
  if (!mongoEnabled()) return current
  const { claims } = await collections()
  const row: ClaimDoc = {
    id: randomUUID(),
    userId,
    dateKey: current.dateKey,
    taskId: def.id,
    reward: def.reward,
    createdAt: new Date().toISOString(),
  }
  try {
    await claims.insertOne(row)
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return industryTasks(userId)
    throw e
  }
  return industryTasks(userId)
}

/** 任务奖励只影响行业影响力，不影响职业续航倒计时 */
export async function taskBonusFor(userId: string): Promise<number> {
  if (!mongoEnabled()) return 0
  const { claims } = await collections()
  const rows = await claims
    .find({ userId, createdAt: { $gte: new Date(Date.now() - 30 * DAY_MS).toISOString() } })
    .project<{ reward: number }>({ reward: 1 })
    .toArray()
  return Math.min(20, rows.reduce((sum, row) => sum + (Number(row.reward) || 0), 0))
}
