import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type LlmCallStatus = 'ok' | 'error' | 'empty' | 'skipped'

export type LlmCallLog = {
  id: string
  createdAt: string
  /** TTL 用 Date；展示仍用 createdAt 字符串 */
  expiresAt: Date
  purpose: string
  model: string
  status: LlmCallStatus
  durationMs: number
  systemPrompt: string
  userPrompt: string
  responseText?: string
  httpStatus?: number
  error?: string
  meta?: Record<string, string | number | boolean | null>
}

const TEXT_LIMIT = 24_000

function clip(text: string, limit = TEXT_LIMIT): string {
  if (text.length <= limit) return text
  return `${text.slice(0, limit)}\n…(truncated ${text.length - limit} chars)`
}

/** 异步落库，不阻塞主链路；失败只打 warn */
export function recordLlmCall(input: {
  purpose: string
  model: string
  status: LlmCallStatus
  durationMs: number
  systemPrompt: string
  userPrompt: string
  responseText?: string
  httpStatus?: number
  error?: string
  meta?: Record<string, string | number | boolean | null>
}): void {
  if (!mongoEnabled()) return
  const now = new Date()
  const omitText = input.systemPrompt === 'embedding' || input.purpose === 'event_extract'
  const doc: LlmCallLog = {
    id: randomUUID(),
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 45 * 24 * 3600_000),
    purpose: input.purpose.slice(0, 64),
    model: input.model.slice(0, 80),
    status: input.status,
    durationMs: Math.max(0, Math.round(input.durationMs)),
    systemPrompt: clip(input.systemPrompt),
    userPrompt: omitText ? '[content omitted]' : clip(input.userPrompt),
    ...(!omitText && input.responseText != null ? { responseText: clip(input.responseText) } : {}),
    ...(input.httpStatus != null ? { httpStatus: input.httpStatus } : {}),
    ...(input.error ? { error: input.error.slice(0, 1000) } : {}),
    ...(input.meta ? { meta: input.meta } : {}),
  }
  void getDb()
    .then((db) => db.collection<LlmCallLog>('llm_call_logs').insertOne(doc))
    .catch((e) => console.warn('[llm] log insert failed', e instanceof Error ? e.message : e))
}

export type LlmCallLogQuery = {
  purpose?: string
  status?: string
  q?: string
  limit?: number
}

export async function listLlmCallLogs(query: LlmCallLogQuery = {}): Promise<LlmCallLog[]> {
  if (!mongoEnabled()) return []
  const db = await getDb()
  const filter: Record<string, unknown> = {}
  if (query.purpose?.trim()) filter.purpose = query.purpose.trim()
  if (query.status?.trim()) filter.status = query.status.trim()
  const q = query.q?.trim().slice(0, 200)
  if (q) {
    const term = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    filter.$or = [
      { purpose: { $regex: term, $options: 'i' } },
      { model: { $regex: term, $options: 'i' } },
      { error: { $regex: term, $options: 'i' } },
      { systemPrompt: { $regex: term, $options: 'i' } },
      { userPrompt: { $regex: term, $options: 'i' } },
      { responseText: { $regex: term, $options: 'i' } },
      { 'meta.postId': q },
      { 'meta.userId': q },
    ]
  }
  const limit = Math.max(1, Math.min(query.limit ?? 80, 200))
  return db
    .collection<LlmCallLog>('llm_call_logs')
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()
}

export async function getLlmCallLog(id: string): Promise<LlmCallLog | null> {
  if (!mongoEnabled() || !id.trim()) return null
  const db = await getDb()
  return db.collection<LlmCallLog>('llm_call_logs').findOne({ id: id.trim() })
}
