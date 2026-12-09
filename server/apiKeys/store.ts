import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type ApiKeyDoc = {
  id: string
  userId: string
  name: string
  prefix: string
  hash: string
  createdAt: string
  lastUsedAt?: string
  revokedAt?: string
}

function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

async function col() {
  const db = await getDb()
  return db.collection<ApiKeyDoc>('api_keys')
}

export function newApiKey(): { key: string; prefix: string; hash: string } {
  const raw = `ehk_${randomBytes(24).toString('base64url')}`
  return { key: raw, prefix: `${raw.slice(0, 12)}…`, hash: hashKey(raw) }
}

export async function createApiKey(userId: string, name: string) {
  if (!mongoEnabled()) throw new Error('当前环境不支持 AccessKey')
  const { key, prefix, hash } = newApiKey()
  const doc: ApiKeyDoc = {
    id: randomUUID(),
    userId,
    name: name.trim().slice(0, 40) || '默认 Key',
    prefix,
    hash,
    createdAt: new Date().toISOString(),
  }
  await (await col()).insertOne(doc)
  return { id: doc.id, name: doc.name, prefix, createdAt: doc.createdAt, key }
}

export async function listApiKeys(userId: string) {
  if (!mongoEnabled()) return []
  const rows = await (await col()).find({ userId }).sort({ createdAt: -1 }).toArray()
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    prefix: r.prefix,
    createdAt: r.createdAt,
    lastUsedAt: r.lastUsedAt ?? null,
    revoked: Boolean(r.revokedAt),
  }))
}

export async function revokeApiKey(userId: string, id: string): Promise<boolean> {
  if (!mongoEnabled()) return false
  const res = await (await col()).updateOne(
    { id, userId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date().toISOString() } },
  )
  return res.modifiedCount > 0
}

/** 用 AccessKey 换用户；撤销或不存在返回 null */
export async function userByApiKey(raw: string): Promise<{ userId: string; keyId: string } | null> {
  if (!mongoEnabled() || !raw.startsWith('ehk_')) return null
  const hash = hashKey(raw)
  const doc = await (await col()).findOne({ hash, revokedAt: { $exists: false } })
  if (!doc) return null
  void (await col()).updateOne({ id: doc.id }, { $set: { lastUsedAt: new Date().toISOString() } })
  return { userId: doc.userId, keyId: doc.id }
}
