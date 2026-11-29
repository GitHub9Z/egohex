import { MongoClient, type Db } from 'mongodb'
import { ensureDbIndexes } from './indexes'

const uri = process.env.MONGODB_URI?.trim() ?? ''

let client: MongoClient | null = null
let dbPromise: Promise<Db> | null = null

export function mongoEnabled(): boolean {
  return uri.length > 0
}

export async function getDb(): Promise<Db> {
  if (!mongoEnabled()) {
    throw new Error('MONGODB_URI is not configured')
  }
  if (!dbPromise) {
    dbPromise = (async () => {
      client = new MongoClient(uri)
      await client.connect()
      const db = client.db(process.env.MONGODB_DB?.trim() || 'egohex')
      await ensureDbIndexes(db)
      return db
    })()
  }
  return dbPromise
}

export async function pingMongo(): Promise<boolean> {
  if (!mongoEnabled()) return false
  try {
    const db = await getDb()
    await db.command({ ping: 1 })
    return true
  } catch {
    return false
  }
}