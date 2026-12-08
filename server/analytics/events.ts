import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type AnalyticsEventDoc = {
  id: string
  userId: string | null
  /** pageview / auth.login / post.create / follow / dm.message … */
  type: string
  path: string
  meta: Record<string, string | number | boolean>
  ip: string
  ua: string
  createdAt: string
}

const TYPE_RE = /^[a-z][a-z0-9._-]{1,40}$/

/** 只留短小的标量，避免把大 payload 写进事件表 */
function cleanMeta(meta: unknown): Record<string, string | number | boolean> {
  if (!meta || typeof meta !== 'object') return {}
  const out: Record<string, string | number | boolean> = {}
  let count = 0
  for (const [key, value] of Object.entries(meta as Record<string, unknown>)) {
    if (count >= 12) break
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,30}$/.test(key)) continue
    if (typeof value === 'string') out[key] = value.slice(0, 200)
    else if (typeof value === 'number' && Number.isFinite(value)) out[key] = value
    else if (typeof value === 'boolean') out[key] = value
    else continue
    count += 1
  }
  return out
}

export async function recordAnalyticsEvent(input: {
  userId: string | null
  type: string
  path?: string
  meta?: unknown
  ip?: string
  ua?: string
}): Promise<void> {
  if (!mongoEnabled()) return
  const type = input.type.trim()
  if (!TYPE_RE.test(type)) return
  const db = await getDb()
  await db.collection<AnalyticsEventDoc>('analytics_events').insertOne({
    id: randomUUID(),
    userId: input.userId ?? null,
    type,
    path: (input.path ?? '').slice(0, 300),
    meta: cleanMeta(input.meta),
    ip: (input.ip ?? '').slice(0, 64),
    ua: (input.ua ?? '').slice(0, 300),
    createdAt: new Date().toISOString(),
  })
}
