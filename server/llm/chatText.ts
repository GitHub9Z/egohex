import { resolveLlmConfig } from './config'
import { recordLlmCall } from './logger'

/** 需要纯文本（不是 JSON）的调用：润色文案等 */
export async function chatText(
  system: string,
  user: string,
  options: {
    temperature?: number
    maxTokens?: number
    timeoutMs?: number
    purpose?: string
    meta?: Record<string, string | number | boolean | null>
  } = {},
): Promise<string | null> {
  const { apiKey, base, model } = resolveLlmConfig()
  const purpose = options.purpose ?? 'chat_text'
  if (!apiKey) {
    recordLlmCall({
      purpose,
      model,
      status: 'skipped',
      durationMs: 0,
      systemPrompt: system,
      userPrompt: user,
      error: 'missing api key',
      meta: options.meta,
    })
    return null
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 25_000)
  const started = Date.now()
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: options.temperature ?? 0.6,
        max_tokens: options.maxTokens ?? 600,
        thinking: { type: 'disabled' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: controller.signal,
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
        meta: options.meta,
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
        meta: options.meta,
      })
      return null
    }
    const text = data.choices?.[0]?.message?.content?.trim()
    if (!text) {
      recordLlmCall({
        purpose,
        model,
        status: 'empty',
        durationMs: Date.now() - started,
        systemPrompt: system,
        userPrompt: user,
        responseText: rawBody,
        httpStatus: res.status,
        meta: options.meta,
      })
      return null
    }
    recordLlmCall({
      purpose,
      model,
      status: 'ok',
      durationMs: Date.now() - started,
      systemPrompt: system,
      userPrompt: user,
      responseText: text,
      httpStatus: res.status,
      meta: options.meta,
    })
    return text
  } catch (e) {
    recordLlmCall({
      purpose,
      model,
      status: 'error',
      durationMs: Date.now() - started,
      systemPrompt: system,
      userPrompt: user,
      error: e instanceof Error ? e.message : 'request failed',
      meta: options.meta,
    })
    return null
  } finally {
    clearTimeout(timer)
  }
}
