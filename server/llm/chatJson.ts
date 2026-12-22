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
  return callProvider<Completion, T>(
    {
      url: base + '/chat/completions',
      apiKey,
      model,
      timeoutMs: 15_000,
      purpose: options.purpose ?? 'chat_json',
      systemPrompt: system,
      userPrompt: user,
      meta: options.meta,
      body: {
        model,
        temperature,
        max_tokens: maxTokens,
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
        return { value: null, text, error: 'invalid json content' }
      }
    },
  )
}
