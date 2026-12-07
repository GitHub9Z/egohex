import { getDb, mongoEnabled } from '@server/db/mongo'

export type SearchRecord = {
  userId: string | null
  query: string
  matchedIds: string[]
  intent?: string
  summary?: string
  /** 用户在「最近搜索」里删掉的记录，运营统计仍保留 */
  hiddenByUser?: boolean
  createdAt: string
}

export async function saveSearch(record: Omit<SearchRecord, 'createdAt'>): Promise<void> {
  if (!mongoEnabled()) return
  const db = await getDb()
  await db.collection<SearchRecord>('searches').insertOne({
    ...record,
    createdAt: new Date().toISOString(),
  })
}

export async function listRecentSearches(userId: string, limit = 20): Promise<SearchRecord[]> {
  if (!mongoEnabled()) return []
  const db = await getDb()
  return db
    .collection<SearchRecord>('searches')
    .find({ userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()
}

/** 最近搜过的不同问题，最新在前 */
export async function listRecentQueries(userId: string, limit = 5): Promise<string[]> {
  if (!mongoEnabled()) return []
  const db = await getDb()
  const rows = await db
    .collection<SearchRecord>('searches')
    .find({ userId, hiddenByUser: { $ne: true }, query: { $ne: '' } })
    .project<{ query: string }>({ query: 1 })
    .sort({ createdAt: -1 })
    .limit(60)
    .toArray()
  const seen = new Set<string>()
  const out: string[] = []
  for (const r of rows) {
    const q = r.query.trim()
    if (!q || seen.has(q)) continue
    seen.add(q)
    out.push(q)
    if (out.length >= limit) break
  }
  return out
}

export async function hideRecentQuery(userId: string, query: string): Promise<void> {
  if (!mongoEnabled()) return
  const db = await getDb()
  await db
    .collection<SearchRecord>('searches')
    .updateMany({ userId, query: query.trim() }, { $set: { hiddenByUser: true } })
}
