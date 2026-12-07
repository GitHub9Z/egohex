import { getDb, mongoEnabled } from '@server/db/mongo'

type Bucket = { count: number; expiresAt: number }
const memory = new Map<string, Bucket>()

/**
 * 固定窗口计数：同一 key 在 windowMs 内最多 limit 次。
 * 返回 true 表示放行（且已计入本次）。
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = Date.now()
  const windowStart = Math.floor(now / windowMs) * windowMs
  const id = `${key}:${windowStart}`

  if (!mongoEnabled()) {
    const cur = memory.get(id)
    if (!cur || cur.expiresAt < now) {
      memory.set(id, { count: 1, expiresAt: windowStart + windowMs })
      return true
    }
    cur.count += 1
    return cur.count <= limit
  }

  const db = await getDb()
  const col = db.collection<{ _id: string; count: number; expiresAt: Date }>('rate_limits')
  const doUpdate = () =>
    col.findOneAndUpdate(
      { _id: id },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowStart + windowMs) } },
      { upsert: true, returnDocument: 'after' },
    )
  let res
  try {
    res = await doUpdate()
  } catch (e) {
    // 两个请求同时 upsert 同一 _id 时，后到的会撞唯一键，重试一次即可命中已存在的文档
    if ((e as { code?: number }).code !== 11000) throw e
    res = await doUpdate()
  }
  return (res?.count ?? 1) <= limit
}

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR
