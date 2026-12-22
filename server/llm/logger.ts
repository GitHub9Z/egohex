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

/** 对话按每次请求等待写入。异常时只向进程日志写入计数信息。 */
export async function recordLlmCall(input: {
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
}): Promise<void> {
  const fallback = () =>
    console.warn('[llm] audit store unavailable', {
      purpose: input.purpose,
      model: input.model,
      status: input.status,
      httpStatus: input.httpStatus,
      totalTokens: input.meta?.totalTokens,
      requestId: input.meta?.requestId,
    })
  if (!mongoEnabled()) {
    if (input.status !== 'skipped') fallback()
    return
  }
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
  try {
    await (await getDb()).collection<LlmCallLog>('llm_call_logs').insertOne(doc)
  } catch {
    fallback()
  }
}

export type LlmCallLogQuery = {
  purpose?: string
  status?: string
  q?: string
  limit?: number
  page?: number
  from?: string
  until?: string
}

// Ops uses Beijing wall time irrespective of the browser/server timezone.
export function logTime(value: string | null) {
  if (!value || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return undefined
  const ms = Date.parse(value + ':00+08:00')
  if (!Number.isFinite(ms) || new Date(ms + 28800000).toISOString().slice(0, 16) !== value) return undefined
  return new Date(ms).toISOString()
}

function logFilter(query: LlmCallLogQuery) {
  const filter: Record<string, unknown> = {}
  if (query.from || query.until) {
    filter.createdAt = {
      ...(query.from ? { $gte: query.from } : {}),
      ...(query.until ? { $lt: query.until } : {}),
    }
  }
  if (query.purpose?.trim()) filter.purpose = query.purpose.trim()
  if (query.status?.trim()) filter.status = query.status.trim()
  const q = query.q?.trim().slice(0, 200)
  if (q) {
    const term = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    filter.$or = [
      { purpose: { $regex: term, $options: 'i' } },
      { model: { $regex: term, $options: 'i' } },
      { 'meta.requestedModel': { $regex: term, $options: 'i' } },
      { error: { $regex: term, $options: 'i' } },
      { systemPrompt: { $regex: term, $options: 'i' } },
      { userPrompt: { $regex: term, $options: 'i' } },
      { responseText: { $regex: term, $options: 'i' } },
      { 'meta.postId': q },
      { 'meta.taskId': q },
      { 'meta.requestId': q },
      { 'meta.responseId': q },
      { 'meta.provider': { $regex: term, $options: 'i' } },
      { 'meta.userId': q },
    ]
  }
  return filter
}

export async function listLlmCallLogs(query: LlmCallLogQuery = {}): Promise<LlmCallLog[]> {
  if (!mongoEnabled()) return []
  const limit = Math.max(1, Math.min(Math.floor(query.limit || 80), 200))
  const page = Number.isSafeInteger(query.page) && query.page! > 0 ? query.page! : 1
  return (await getDb())
    .collection<LlmCallLog>('llm_call_logs')
    .find(logFilter(query))
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray()
}

export async function llmUsageSummary(query: LlmCallLogQuery) {
  const empty = { count: 0, withUsage: 0, tokens: 0, insufficient: 0 }
  if (!mongoEnabled()) return empty
  const [row] = await (
    await getDb()
  )
    .collection<LlmCallLog>('llm_call_logs')
    .aggregate<typeof empty>([
      { $match: logFilter(query) },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          tokens: { $sum: '$meta.totalTokens' },
          withUsage: { $sum: { $cond: [{ $isNumber: '$meta.totalTokens' }, 1, 0] } },
          insufficient: { $sum: { $cond: [{ $eq: ['$httpStatus', 402] }, 1, 0] } },
        },
      },
      { $project: { _id: 0 } },
    ])
    .toArray()
  return row ?? empty
}

export async function getLlmCallLog(id: string): Promise<LlmCallLog | null> {
  if (!mongoEnabled() || !id.trim()) return null
  const db = await getDb()
  return db.collection<LlmCallLog>('llm_call_logs').findOne({ id: id.trim() })
}
