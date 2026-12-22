import { recordLlmCall, type LlmCallLog } from './logger'

type Meta = NonNullable<LlmCallLog['meta']>
type Call = Pick<LlmCallLog, 'purpose' | 'model' | 'systemPrompt' | 'userPrompt' | 'meta'> & {
  url: string
  apiKey: string
  timeoutMs: number
  body: object
}
type Envelope = {
  id?: string
  model?: string
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    total_tokens?: number
    prompt_cache_hit_tokens?: number
    prompt_cache_miss_tokens?: number
    completion_tokens_details?: { reasoning_tokens?: number }
  }
}

export type Completion<M = { content?: string }> = {
  choices?: { message?: M; finish_reason?: string }[]
}

function collectUsage(data: Envelope, meta: Meta) {
  if (typeof data?.id === 'string') meta.responseId = data.id.slice(0, 160)
  const usage = data?.usage
  if (!usage) return
  const fields = {
    promptTokens: usage.prompt_tokens,
    completionTokens: usage.completion_tokens,
    totalTokens: usage.total_tokens,
    cachedTokens: usage.prompt_cache_hit_tokens,
    uncachedTokens: usage.prompt_cache_miss_tokens,
    reasoningTokens: usage.completion_tokens_details?.reasoning_tokens,
  }
  for (const [name, count] of Object.entries(fields)) {
    if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0) meta[name] = count
  }
  if (
    meta.totalTokens == null &&
    typeof meta.promptTokens === 'number' &&
    typeof meta.completionTokens === 'number'
  )
    meta.totalTokens = meta.promptTokens + meta.completionTokens
}

// One entry per HTTP attempt, even if parsing or a later tool call fails.
// Only retain the provider host and allowlisted usage fields, never auth headers.
export async function callProvider<T, R>(
  { url, apiKey, body, timeoutMs, ...call }: Call,
  decode: (data: T, meta: Meta) => { value: R | null; text?: string; error?: string },
): Promise<R | null> {
  const started = Date.now()
  const meta: Meta = { ...call.meta }
  const log = { ...call, meta, status: 'error', durationMs: 0 } as Parameters<typeof recordLlmCall>[0]
  try {
    if (!apiKey) {
      log.status = 'skipped'
      log.error = 'missing api key'
      return null
    }
    meta.provider = new URL(url).hostname
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify(body),
    })
    log.httpStatus = res.status
    const id = res.headers.get('x-request-id') || res.headers.get('x-ds-trace-id')
    if (id) meta.requestId = id.slice(0, 160)
    const raw = await res.text()
    if (!res.ok) {
      log.error = 'http ' + res.status
      return null
    }
    let data: T & Envelope
    try {
      data = JSON.parse(raw)
    } catch {
      log.error = 'invalid json envelope'
      return null
    }
    collectUsage(data, meta)
    if (typeof data?.model === 'string' && data.model && data.model !== call.model) {
      meta.requestedModel = call.model
      log.model = data.model
    }
    const result = decode(data, meta)
    log.responseText = result.text
    log.error = result.error
    log.status = result.error ? 'error' : result.value == null ? 'empty' : 'ok'
    return result.value
  } catch (e) {
    log.error = e instanceof Error ? e.message.replaceAll(apiKey, '[redacted]') : 'request failed'
    return null
  } finally {
    log.durationMs = Date.now() - started
    await recordLlmCall(log)
  }
}
