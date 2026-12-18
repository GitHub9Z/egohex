import { resolveLlmConfig } from './config'
import { recordLlmCall } from './logger'

export async function chatJsonCompletion<T>(
  system: string,
  user: string,
  options?: {
    temperature?: number
    maxTokens?: number
    purpose?: string
    meta?: Record<string, string | number | boolean | null>
  },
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
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    })
    const rawBody = await res.text().catch(() => '')
    if (!res.ok) {
      recordLlmCall({
        purpose,
        model,
        status: 'error',
        durationMs: Date.now() - started,
        systemPrompt: system,
        userPrompt: user,
        responseText: rawBody,
        httpStatus: res.status,
        error: `http ${res.status}`,
        meta: options?.meta,
      })
      return null
    }
    let data: { choices?: { message?: { content?: string } }[] }
    try {
      data = JSON.parse(rawBody) as { choices?: { message?: { content?: string } }[] }
    } catch {
      recordLlmCall({
        purpose,
        model,
        status: 'error',
        durationMs: Date.now() - started,
        systemPrompt: system,
        userPrompt: user,
        responseText: rawBody,
        httpStatus: res.status,
        error: 'invalid json envelope',
        meta: options?.meta,
      })
      return null
    }
    const raw = data.choices?.[0]?.message?.content
    if (!raw) {
      recordLlmCall({
        purpose,
        model,
        status: 'empty',
        durationMs: Date.now() - started,
        systemPrompt: system,
        userPrompt: user,
        responseText: rawBody,
        httpStatus: res.status,
        meta: options?.meta,
      })
      return null
    }
    try {
      const parsed = JSON.parse(raw) as T
      recordLlmCall({
        purpose,
        model,
        status: 'ok',
        durationMs: Date.now() - started,
        systemPrompt: system,
        userPrompt: user,
        responseText: raw,
        httpStatus: res.status,
        meta: options?.meta,
      })
      return parsed
    } catch {
      recordLlmCall({
        purpose,
        model,
        status: 'error',
        durationMs: Date.now() - started,
        systemPrompt: system,
        userPrompt: user,
        responseText: raw,
        httpStatus: res.status,
        error: 'invalid json content',
        meta: options?.meta,
      })
      return null
    }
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
