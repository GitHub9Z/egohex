import { awardIntro } from '@server/pet/intro'
import { isAgentSource } from '@/lib/agentBrand'
import { createHash, randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { fail } from '@server/errors'
import { cleanCustomTag, TAG_CATEGORIES, type TagCategory } from '@/data/presetTags'
import {
  AUTOMATION_LIMITS,
  type AutomationDraft,
  type AutomationFrequency,
  type AutomationTaskDoc,
  type ClientAutomationTask,
} from '@/types/automation'
import type { PostTagRef } from '@/types/post'

const TZ = 'Asia/Shanghai'

async function tasksCol() {
  const db = await getDb()
  return db.collection<AutomationTaskDoc>('automation_tasks')
}

export async function runsCol() {
  const db = await getDb()
  return db.collection<{ taskId: string; userId: string; dateKey: string; postId: string; createdAt: string }>(
    'automation_runs',
  )
}

export function shanghaiDateKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** 北京时间的星期（0=周日）与当天已过分钟数 */
export function shanghaiClock(now = new Date()): { weekday: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'))
  const hour = Number(get('hour')) % 24
  return { weekday: wd < 0 ? 0 : wd, minutes: hour * 60 + Number(get('minute')) }
}

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** 人设日报的随机时段窗口（北京时间） */
function windowConfig(): { start: number; span: number } {
  const raw = (process.env.DAILY_DIGEST_WINDOW || '').trim()
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(raw)
  if (m) {
    const start = Math.min(23, Math.max(0, Number(m[1])))
    const end = Math.min(24, Math.max(start + 1, Number(m[2])))
    return { start, span: (end - start) * 60 }
  }
  return { start: 9, span: 12 * 60 }
}

/** 某个任务在某天的执行分钟：用户任务用设定时间，人设任务按 id+日期随机且当天固定 */
export function slotMinuteFor(task: Pick<AutomationTaskDoc, 'id' | 'kind' | 'timeMinutes'>, dateKey: string): number {
  if (task.kind !== 'persona') return task.timeMinutes
  const { start, span } = windowConfig()
  return start * 60 + (hash(`${task.id}:${dateKey}`) % span)
}

/** 用 UTC 迭代推算北京时间，避免依赖服务器本地时区 */
function startOfBeijingDay(d: Date): Date {
  const shifted = new Date(d.getTime() + 8 * 3600_000)
  shifted.setUTCHours(0, 0, 0, 0)
  return new Date(shifted.getTime() - 8 * 3600_000)
}

export function nextRunAt(task: AutomationTaskDoc, now = new Date()): Date {
  const { weekday, minutes } = shanghaiClock(now)
  const today = startOfBeijingDay(now)
  for (let i = 0; i < 8; i++) {
    const dayStart = new Date(today.getTime() + i * 86_400_000)
    const slot = slotMinuteFor(task, shanghaiDateKey(dayStart))
    const wd = (weekday + i) % 7
    if (task.frequency === 'weekly' && wd !== (task.weekday ?? 0)) continue
    if (i === 0 && minutes >= slot) continue
    return new Date(dayStart.getTime() + slot * 60_000)
  }
  return new Date(now.getTime() + 86_400_000)
}

/** 到点且今天还没跑过（是否已跑由 automation_runs 判断） */
export function isDue(task: AutomationTaskDoc, now = new Date()): boolean {
  if (task.kind === 'external' || !task.enabled) return false
  const { weekday, minutes } = shanghaiClock(now)
  if (task.frequency === 'weekly' && weekday !== (task.weekday ?? 0)) return false
  return minutes >= slotMinuteFor(task, shanghaiDateKey(now))
}

function cleanTags(raw: unknown): PostTagRef[] {
  if (!Array.isArray(raw)) return []
  const out: PostTagRef[] = []
  const seen = new Set<string>()
  for (const r of raw) {
    const x = (r ?? {}) as Record<string, unknown>
    const category = (TAG_CATEGORIES as string[]).includes(String(x.category)) ? (x.category as TagCategory) : 'skill'
    const tag = cleanCustomTag(String(x.tag ?? ''))
    if (!tag || seen.has(`${category}:${tag}`)) continue
    seen.add(`${category}:${tag}`)
    out.push({ category, tag })
    if (out.length >= AUTOMATION_LIMITS.tags) break
  }
  return out
}

function parseTime(v: unknown): number {
  if (typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v)) {
    const [h, m] = v.split(':').map(Number)
    if (h! >= 0 && h! < 24 && m! >= 0 && m! < 60) return h! * 60 + m!
  }
  const n = Number(v)
  if (Number.isFinite(n) && n >= 0 && n < 1440) return Math.floor(n)
  return 9 * 60
}

export function normalizeDraft(raw: Partial<AutomationDraft> & { time?: string | number }): AutomationDraft {
  const prompt = String(raw.prompt ?? '')
    .trim()
    .slice(0, AUTOMATION_LIMITS.prompt)
  if (prompt.length < 10) fail(400, '提示词至少 10 个字，写清楚要发什么')
  const agent = raw.agent
  if (agent !== undefined && !isAgentSource(agent)) fail(400, '不支持该执行者')
  if (agent && /Authorization\s*:\s*Bearer\s+/i.test(prompt)) fail(400, '只填写写作要求，请勿粘贴访问密钥')
  const frequency: AutomationFrequency =
    agent && raw.frequency === 'once' ? 'once' : raw.frequency === 'weekly' ? 'weekly' : 'daily'
  const weekday = frequency === 'weekly' ? Math.min(6, Math.max(0, Math.floor(Number(raw.weekday) || 0))) : undefined
  return {
    prompt,
    ...(agent ? { agent } : {}),
    frequency,
    timeMinutes: frequency === 'once' ? 0 : parseTime(raw.time ?? raw.timeMinutes),
    ...(weekday !== undefined ? { weekday } : {}),
    visibility: raw.visibility === 'friends' ? 'friends' : 'public',
    useNews: !agent,
    tags: cleanTags(raw.tags),
    enabled: !agent && raw.enabled !== false,
  }
}

async function toClient(task: AutomationTaskDoc): Promise<ClientAutomationTask> {
  const { userId: _uid, randomSlot: _rs, ...rest } = task
  if (task.kind === 'external') return { ...rest, ranToday: false, nextRunAt: null }
  const dateKey = shanghaiDateKey()
  const ranToday = Boolean(await (await runsCol()).findOne({ taskId: task.id, dateKey }))
  return { ...rest, ranToday, nextRunAt: task.enabled ? nextRunAt(task).toISOString() : null }
}

/** 信息流只需知道是否已有任务，无需读取提示词或逐个查询运行记录。 */
export async function hasUserTask(userId: string) {
  return Boolean(
    await (await tasksCol()).findOne({ userId, kind: { $in: ['user', 'external'] } }, { projection: { _id: 1 } }),
  )
}

/** 只列用户自己建的任务；系统的人设任务不暴露给前端 */
export async function listTasks(userId: string): Promise<ClientAutomationTask[]> {
  if (!mongoEnabled()) return []
  const rows = await (
    await tasksCol()
  )
    .find({ userId, kind: { $in: ['user', 'external'] } }, { projection: { _id: 0 } })
    .sort({ createdAt: 1 })
    .toArray()
  return Promise.all(rows.map(toClient))
}

export async function getTask(id: string): Promise<AutomationTaskDoc | null> {
  if (!mongoEnabled()) return null
  return (await tasksCol()).findOne({ id })
}

export async function createTask(userId: string, draft: AutomationDraft): Promise<ClientAutomationTask> {
  const col = await tasksCol()
  if (draft.agent !== undefined) {
    if (!isAgentSource(draft.agent)) fail(400, '不支持该执行者')
    // Use Mongo's unique _id for idempotent copies, including concurrent retries.
    // Store only normalized configuration. The rendered instructions contain a private key.
    const fields = normalizeDraft(draft)
    const _id =
      'external-' +
      createHash('sha256')
        .update(JSON.stringify([userId, fields]))
        .digest('hex')
    const now = new Date().toISOString()
    const external = (await getDb()).collection<AutomationTaskDoc & { _id: string }>('automation_tasks')
    const saved = await external.findOneAndUpdate(
      { _id },
      {
        $setOnInsert: {
          ...fields,
          kind: 'external',
          enabled: false,
          userId,
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true, returnDocument: 'after', projection: { _id: 0 } },
    )
    if (!saved) fail(500, '记录任务失败')
    await awardIntro(userId, 'automation')
    return toClient(saved)
  }
  const count = await col.countDocuments({ userId, kind: 'user' })
  if (count >= AUTOMATION_LIMITS.tasksPerUser) {
    fail(400, `最多同时保留 ${AUTOMATION_LIMITS.tasksPerUser} 个任务，先删掉一个`)
  }
  const now = new Date().toISOString()
  const task: AutomationTaskDoc = {
    id: randomUUID(),
    kind: 'user',
    userId,
    ...draft,
    createdAt: now,
    updatedAt: now,
  }
  await col.insertOne(task)
  await awardIntro(userId, 'automation')
  return toClient(task)
}

export async function updateTask(
  userId: string,
  id: string,
  draft: Partial<AutomationDraft> & { time?: string | number },
  current: AutomationTaskDoc,
): Promise<ClientAutomationTask> {
  if (current.userId !== userId || current.kind !== 'user') fail(403, '只能修改自己的任务')
  const merged = normalizeDraft({
    prompt: draft.prompt ?? current.prompt,
    frequency: draft.frequency ?? current.frequency,
    time: draft.time ?? draft.timeMinutes ?? current.timeMinutes,
    weekday: draft.weekday ?? current.weekday,
    visibility: draft.visibility ?? current.visibility,
    useNews: draft.useNews ?? current.useNews,
    tags: draft.tags ?? current.tags,
    enabled: draft.enabled ?? current.enabled,
  })
  const { weekday, ...rest } = merged
  const $set: Record<string, unknown> = { ...rest, updatedAt: new Date().toISOString() }
  const $unset: Record<string, ''> = {}
  if (weekday === undefined) $unset.weekday = ''
  else $set.weekday = weekday

  await (await tasksCol()).updateOne({ id, userId }, { $set, ...($unset.weekday ? { $unset } : {}) })
  return toClient({
    ...current,
    ...(merged as Partial<AutomationTaskDoc>),
    updatedAt: String($set.updatedAt),
  } as AutomationTaskDoc)
}

export async function deleteTask(userId: string, id: string): Promise<void> {
  const res = await (await tasksCol()).deleteOne({ id, userId, kind: { $in: ['user', 'external'] } })
  if (!res.deletedCount) fail(404, '任务不存在')
}

export async function markRun(
  id: string,
  patch: { lastRunAt?: string; lastRunDateKey?: string; lastError?: string | null },
): Promise<void> {
  const $set: Record<string, unknown> = { updatedAt: new Date().toISOString() }
  if (patch.lastRunAt) $set.lastRunAt = patch.lastRunAt
  if (patch.lastRunDateKey) $set.lastRunDateKey = patch.lastRunDateKey
  if (patch.lastError === null) $set.lastError = undefined
  else if (patch.lastError) $set.lastError = patch.lastError
  await (await tasksCol()).updateOne({ id }, { $set })
}

export async function listEnabledTasks(limit = 300): Promise<AutomationTaskDoc[]> {
  return (await tasksCol()).find({ enabled: true, kind: 'user' }).limit(limit).toArray()
}

export async function listDueTasks(limit = 300): Promise<AutomationTaskDoc[]> {
  const now = new Date()
  const rows = await (await tasksCol()).find({ enabled: true, kind: 'user' }).limit(limit).toArray()
  return rows.filter((t) => isDue(t, now))
}
