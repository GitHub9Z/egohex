import { parseLlmJsonObject } from '@/lib/parseLlmJson'
import { resolveLlmConfig } from './config'
import { recordLlmCall } from './logger'

type ChatJsonOptions = {
  temperature?: number
  maxTokens?: number
  purpose?: string
  meta?: Record<string, string | number | boolean | null>
}

async function requestOnce(
  apiKey: string,
  base: string,
  model: string,
  system: string,
  user: string,
  options: ChatJsonOptions | undefined,
): Promise<{ ok: true; raw: string; httpStatus: number; finishReason?: string } | { ok: false; httpStatus?: number; body: string; error: string }> {
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      model,
      temperature: options?.temperature ?? 0.35,
      max_tokens: options?.maxTokens ?? 1200,
      // DeepSeek 默认开 thinking，分类/抽事件等短任务关掉以省成本
      thinking: { type: 'disabled' },
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  })
  const rawBody = await res.text().catch(() => '')
  if (!res.ok) return { ok: false, httpStatus: res.status, body: rawBody, error: `http ${res.status}` }
  let data: { choices?: { message?: { content?: string }; finish_reason?: string }[] }
  try {
    data = JSON.parse(rawBody) as typeof data
  } catch {
    return { ok: false, httpStatus: res.status, body: rawBody, error: 'invalid json envelope' }
  }
  const choice = data.choices?.[0]
  const raw = choice?.message?.content
  if (!raw) return { ok: false, httpStatus: res.status, body: rawBody, error: 'empty' }
  return { ok: true, raw, httpStatus: res.status, finishReason: choice?.finish_reason }
}

export async function chatJsonCompletion<T>(
  system: string,
  user: string,
  options?: ChatJsonOptions,
): Promise<T | null> {
  const { apiKey, base, model } = resolveLlmConfig()
  const purpose = options?.purpose ?? 'chat_json'
  if (!apiKey) {
    recordLlmCall({
      purpose,
      model,
      status: 'skipped',
      durationMs: 0,
      systemPrompt: system,
      userPrompt: user,
      error: 'missing api key',
      meta: options?.meta,
    })
    return null
  }

  const started = Date.now()
  try {
    let lastRaw = ''
    let lastHttp = 0
    let lastFinish: string | undefined
    // 截断/夹杂 markdown 时最多再试一次（截断则加大 max_tokens）
    for (let attempt = 0; attempt < 2; attempt++) {
      const attemptOpts =
        attempt === 0
          ? options
          : {
              ...options,
              maxTokens: Math.max(options?.maxTokens ?? 1200, 1800),
              temperature: Math.min(options?.temperature ?? 0.35, 0.2),
            }
      const result = await requestOnce(apiKey, base, model, system, user, attemptOpts)
      if (!result.ok) {
        recordLlmCall({
          purpose,
          model,
          status: result.error === 'empty' ? 'empty' : 'error',
          durationMs: Date.now() - started,
          systemPrompt: system,
          userPrompt: user,
          responseText: result.body,
          httpStatus: result.httpStatus,
          error: result.error === 'empty' ? undefined : result.error,
          meta: { ...options?.meta, attempt },
        })
        return null
      }
      lastRaw = result.raw
      lastHttp = result.httpStatus
      lastFinish = result.finishReason
      try {
        const parsed = parseLlmJsonObject<T>(result.raw)
        recordLlmCall({
          purpose,
          model,
          status: 'ok',
          durationMs: Date.now() - started,
          systemPrompt: system,
          userPrompt: user,
          responseText: result.raw,
          httpStatus: result.httpStatus,
          meta: {
            ...options?.meta,
            attempt,
            ...(lastFinish ? { finishReason: lastFinish } : {}),
          },
        })
        return parsed
      } catch {
        if (attempt === 0 && lastFinish === 'length') continue
        if (attempt === 0) continue
      }
    }
    recordLlmCall({
      purpose,
      model,
      status: 'error',
      durationMs: Date.now() - started,
      systemPrompt: system,
      userPrompt: user,
      responseText: lastRaw,
      httpStatus: lastHttp,
      error: 'invalid json content',
      meta: {
        ...options?.meta,
        attempt: 1,
        ...(lastFinish ? { finishReason: lastFinish } : {}),
      },
    })
    return null
  } catch (e) {
    recordLlmCall({
      purpose,
      model,
      status: 'error',
      durationMs: Date.now() - started,
      systemPrompt: system,
      userPrompt: user,
      error: e instanceof Error ? e.message : 'request failed',
      meta: options?.meta,
    })
    return null
  }
}
