import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type AgentConfigDoc = {
  userId: string
  provider: 'coze'
  botId: string
  apiKey: string
  enabled: boolean
  updatedAt: string
}

function key(): Buffer {
  const raw = process.env.AGENT_SECRET || process.env.FEISHU_TOKEN_SECRET || 'egohex-agent-dev'
  return createHash('sha256').update(raw).digest()
}

function enc(plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')
}

function dec(payload: string): string {
  try {
    const buf = Buffer.from(payload, 'base64')
    const decipher = createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12))
    decipher.setAuthTag(buf.subarray(12, 28))
    return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8')
  } catch {
    return ''
  }
}

async function col() {
  const db = await getDb()
  return db.collection<AgentConfigDoc>('agent_configs')
}

export async function getAgentConfig(userId: string): Promise<{ provider: 'coze'; botId: string; apiKey: string; enabled: boolean } | null> {
  if (!mongoEnabled()) return null
  const doc = await (await col()).findOne({ userId })
  if (!doc) return null
  const apiKey = dec(doc.apiKey)
  if (!apiKey) return null
  return { provider: 'coze', botId: doc.botId, apiKey, enabled: Boolean(doc.enabled) }
}

export async function saveAgentConfig(
  userId: string,
  input: { botId?: string; apiKey?: string; enabled?: boolean },
): Promise<void> {
  const existing = await getAgentConfig(userId)
  const botId = (input.botId ?? existing?.botId ?? '').trim()
  const apiKey = (input.apiKey ?? existing?.apiKey ?? '').trim()
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(botId)) throw new Error('Bot ID 格式不正确')
  if (!apiKey) throw new Error('请填写 Coze API Key')
  const enabled = input.enabled ?? existing?.enabled ?? true
  await (await col()).updateOne(
    { userId },
    {
      $set: {
        userId,
        provider: 'coze',
        botId,
        apiKey: enc(apiKey),
        enabled,
        updatedAt: new Date().toISOString(),
      },
    },
    { upsert: true },
  )
}

export async function deleteAgentConfig(userId: string): Promise<void> {
  if (!mongoEnabled()) return
  await (await col()).deleteOne({ userId })
}

/** 主人手动回消息后，暂停该会话的 AI 代聊一段时间 */
export async function pauseAgentForPeer(userId: string, peerId: string, hours = 12): Promise<void> {
  if (!mongoEnabled()) return
  const db = await getDb()
  await db.collection('agent_pauses').updateOne(
    { userId, peerId },
    { $set: { until: Date.now() + hours * 3600_000 } },
    { upsert: true },
  )
}

export async function isAgentPaused(userId: string, peerId: string): Promise<boolean> {
  if (!mongoEnabled()) return false
  const db = await getDb()
  const row = await db.collection<{ userId: string; peerId: string; until: number }>('agent_pauses').findOne({ userId, peerId })
  return Boolean(row && row.until > Date.now())
}
