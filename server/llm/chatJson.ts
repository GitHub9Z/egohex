import { parseLlmJsonObject } from '@/lib/parseLlmJson'
import { resolveLlmConfig } from './config'
import { callProvider, type Completion } from './provider'

type ChatJsonOptions = {
  temperature?: number
  maxTokens?: number
  purpose?: string
  meta?: Record<string, string | number | boolean | null>
}

export async function chatJsonCompletion<T>(
  system: string,
  user: string,
  options: ChatJsonOptions = {},
): Promise<T | null> {
  const { apiKey, base, model } = resolveLlmConfig()
  const maxTokens = options.maxTokens ?? 1200
  const temperature = options.temperature ?? 0.35
  for (let attempt = 0; attempt < 2; attempt++) {
    let retry = false
    const value = await callProvider<Completion, T>(
      {
        url: base + '/chat/completions',
        apiKey,
        model,
        timeoutMs: 15_000,
        purpose: options.purpose ?? 'chat_json',
        systemPrompt: system,
        userPrompt: user,
        meta: { ...options.meta, attempt },
        body: {
          model,
          temperature: attempt ? Math.min(temperature, 0.2) : temperature,
          max_tokens: attempt ? Math.max(maxTokens, 1800) : maxTokens,
          thinking: { type: 'disabled' },
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        },
      },
      (data, meta) => {
        const choice = data?.choices?.[0]
        if (choice?.finish_reason) meta.finishReason = choice.finish_reason
        const text = choice?.message?.content
        if (!text) return { value: null }
        try {
          return { value: parseLlmJsonObject<T>(text), text }
        } catch {
          retry = true
          return { value: null, text, error: 'invalid json content' }
        }
      },
    )
    if (!retry) return value
  }
  return null
}
