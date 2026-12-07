import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { fail } from '@server/http'
import type { UserCardDoc } from '@server/profile/cardRepository'
import { industryOf } from '@server/news/digest'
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
const BOOTSTRAP_TTL_MS = 60 * 60 * 1000
const BOOTSTRAP_DOC = 'automation_bootstrap'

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
  if (!task.enabled) return false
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
    const category = (TAG_CATEGORIES as string[]).includes(String(x.category))
      ? (x.category as TagCategory)
      : 'skill'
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
  const prompt = String(raw.prompt ?? '').trim().slice(0, AUTOMATION_LIMITS.prompt)
  if (prompt.length < 10) fail(400, '提示词至少 10 个字，写清楚要发什么')
  const frequency: AutomationFrequency = raw.frequency === 'weekly' ? 'weekly' : 'daily'
  const weekday =
    frequency === 'weekly' ? Math.min(6, Math.max(0, Math.floor(Number(raw.weekday) || 0))) : undefined
  return {
    prompt,
    frequency,
    timeMinutes: parseTime(raw.time ?? raw.timeMinutes),
    ...(weekday !== undefined ? { weekday } : {}),
    visibility: raw.visibility === 'friends' ? 'friends' : 'public',
    useNews: Boolean(raw.useNews),
    tags: cleanTags(raw.tags),
    enabled: raw.enabled === false ? false : true,
  }
}

async function toClient(task: AutomationTaskDoc): Promise<ClientAutomationTask> {
  const dateKey = shanghaiDateKey()
  const ranToday = Boolean(await (await runsCol()).findOne({ taskId: task.id, dateKey }))
  const { userId: _uid, randomSlot: _rs, ...rest } = task
  return { ...rest, ranToday, nextRunAt: task.enabled ? nextRunAt(task).toISOString() : null }
}

/** 只列用户自己建的任务；系统的人设任务不暴露给前端 */
export async function listTasks(userId: string): Promise<ClientAutomationTask[]> {
  if (!mongoEnabled()) return []
  const rows = await (await tasksCol())
    .find({ userId, kind: 'user' })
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
  const res = await (await tasksCol()).deleteOne({ id, userId, kind: 'user' })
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
  return (await tasksCol()).find({ enabled: true }).limit(limit).toArray()
}

export async function listDueTasks(limit = 300): Promise<AutomationTaskDoc[]> {
  const now = new Date()
  const rows = await (await tasksCol()).find({ enabled: true }).limit(limit).toArray()
  return rows.filter((t) => isDue(t, now))
}

function personaPrompt(card: UserCardDoc): string {
  const name = (card.displayName || '人设').trim()
  return [
    `每天为「${name}」发一篇${industryOf(card)}领域行业日报：`,
    '挑 2-4 条最近新闻，用第一人称、像真人分享，附来源链接，正文不超过 900 字。',
    '（系统任务，由 EgoHex 自动维护，用户不可编辑）',
  ].join('')
}

function personaTags(card: UserCardDoc): PostTagRef[] {
  const out: PostTagRef[] = []
  for (const category of TAG_CATEGORIES) {
    for (const tag of card.tagGroups?.[category] ?? []) {
      out.push({ category, tag })
      if (out.length >= 3) return out
    }
  }
  return out
}

/**
 * 为最活跃的一批 AI 人设准备日报任务。
 * 用固定 id（persona:<id>）做幂等，随人设增删自动补齐/停用；
 * 不再单独维护 persona_digests 表，人设与用户任务同表、同调度。
 */
export async function ensurePersonaTasks(): Promise<{ enabled: number; disabled: number }> {
  const db = await getDb()
  const cards = await db
    .collection<UserCardDoc>('user_cards')
    .find({ isAiPersona: true })
    .limit(200)
    .toArray()
  if (!cards.length) return { enabled: 0, disabled: 0 }

  const ids = cards.map((c) => c.userId)
  const [connRows, followRows] = await Promise.all([
    db
      .collection('connections')
      .aggregate<{ _id: string; n: number }>([
        { $match: { $or: [{ userLow: { $in: ids } }, { userHigh: { $in: ids } }] } },
        { $project: { p: { $cond: [{ $in: ['$userLow', ids] }, '$userLow', '$userHigh'] } } },
        { $group: { _id: '$p', n: { $sum: 1 } } },
      ])
      .toArray(),
    db
      .collection('follows')
      .aggregate<{ _id: string; n: number }>([
        { $match: { followeeId: { $in: ids } } },
        { $group: { _id: '$followeeId', n: { $sum: 1 } } },
      ])
      .toArray(),
  ])

  const score = new Map<string, number>()
  for (const r of connRows) score.set(r._id, (score.get(r._id) ?? 0) + r.n)
  for (const r of followRows) score.set(r._id, (score.get(r._id) ?? 0) + r.n * 2)

  const envMax = Number(process.env.DAILY_DIGEST_MAX)
  const max = Number.isFinite(envMax) && envMax > 0 ? envMax : AUTOMATION_LIMITS.personaDaily
  const selected = cards
    .map((card) => ({ card, s: score.get(card.userId) ?? 0 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, max)
    .map((x) => x.card)

  const now = new Date().toISOString()
  const col = await tasksCol()
  for (const card of selected) {
    await col.updateOne(
      { id: `persona:${card.userId}` },
      {
        $set: {
          kind: 'persona',
          userId: card.userId,
          prompt: personaPrompt(card),
          frequency: 'daily',
          randomSlot: true,
          timeMinutes: 9 * 60,
          visibility: 'public',
          useNews: true,
          tags: personaTags(card),
          enabled: true,
          updatedAt: now,
        },
        $setOnInsert: { id: `persona:${card.userId}`, createdAt: now },
      },
      { upsert: true },
    )
  }

  const disabled = await col.updateMany(
    { kind: 'persona', userId: { $nin: selected.map((c) => c.userId) }, enabled: true },
    { $set: { enabled: false, updatedAt: now } },
  )
  return { enabled: selected.length, disabled: disabled.modifiedCount }
}

/** 人设任务随人设增删变化，每小时刷新一次即可 */
export async function shouldBootstrap(): Promise<boolean> {
  const db = await getDb()
  const doc = await db
    .collection<{ _id: string; at: number }>('settings')
    .findOne({ _id: BOOTSTRAP_DOC as unknown as never })
  return !doc || Date.now() - doc.at > BOOTSTRAP_TTL_MS
}

export async function markBootstrap(): Promise<void> {
  const db = await getDb()
  await db.collection('settings').updateOne(
    { _id: BOOTSTRAP_DOC as unknown as never },
    { $set: { at: Date.now() } },
    { upsert: true },
  )
}
