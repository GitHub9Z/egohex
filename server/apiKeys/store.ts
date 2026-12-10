import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type ApiKeyDoc = {
  id: string
  userId: string
  name: string
  prefix: string
  hash: string
  /** 仅 WorkBuddy 提示词需要回显，加密保存 */
  enc?: string
  createdAt: string
  lastUsedAt?: string
  revokedAt?: string
}

function secret(): Buffer {
  return createHash('sha256').update(process.env.API_KEY_SECRET || process.env.AGENT_SECRET || 'egohex-api-key').digest()
}

function encrypt(raw: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', secret(), iv)
  const data = Buffer.concat([cipher.update(raw, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')
}

function decrypt(payload: string): string {
  try {
    const buf = Buffer.from(payload, 'base64')
    const decipher = createDecipheriv('aes-256-gcm', secret(), buf.subarray(0, 12))
    decipher.setAuthTag(buf.subarray(12, 28))
    return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8')
  } catch {
    return ''
  }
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
    enc: encrypt(key),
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


export async function getOrCreateAgentKey(userId: string, _label: string): Promise<string> {
  if (!mongoEnabled()) throw new Error('当前环境不支持 AccessKey')
  const rows = await col()
  const existing = await rows.findOne({
    userId,
    revokedAt: { $exists: false },
    enc: { $exists: true },
  })
  if (existing?.enc) {
    const raw = decrypt(existing.enc)
    if (raw) return raw
  }
  const created = await createApiKey(userId, 'AccessKey')
  return created.key
}

/** 每个用户只保留一个 Key；重置会撤销旧 Key 并返回新 Key */
/** 注册即生成；已有 Key 则直接返回，保证一个用户一个 Key */
export async function ensureApiKey(userId: string): Promise<{ key: string; prefix: string }> {
  const rows = await col()
  const existing = await rows.findOne({ userId, revokedAt: { $exists: false }, enc: { $exists: true } })
  if (existing?.enc) {
    const raw = decrypt(existing.enc)
    if (raw) return { key: raw, prefix: existing.prefix }
  }
  const created = await createApiKey(userId, 'AccessKey')
  return { key: created.key, prefix: created.prefix }
}

export async function resetApiKey(userId: string) {
  if (!mongoEnabled()) throw new Error('当前环境不支持 AccessKey')
  const rows = await col()
  await rows.updateMany(
    { userId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date().toISOString() } },
  )
  return createApiKey(userId, 'AccessKey')
}

export async function getOrCreateWorkbuddyKey(userId: string): Promise<string> {
  return getOrCreateAgentKey(userId, 'WorkBuddy 提示词')
}
