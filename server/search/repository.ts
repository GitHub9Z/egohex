import { getDb, mongoEnabled } from '@server/db/mongo'

export type SearchRecord = {
  userId: string | null
  query: string
  matchedIds: string[]
  intent?: string
  summary?: string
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