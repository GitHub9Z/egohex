import { resolveLlmConfig } from './config'
import { callProvider, type Completion } from './provider'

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
  return callProvider<Completion, string>(
    {
      url: base + '/chat/completions',
      apiKey,
      model,
      timeoutMs: options.timeoutMs ?? 25_000,
      purpose: options.purpose ?? 'chat_text',
      systemPrompt: system,
      userPrompt: user,
      meta: options.meta,
      body: {
        model,
        temperature: options.temperature ?? 0.6,
        max_tokens: options.maxTokens ?? 600,
        thinking: { type: 'disabled' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      },
    },
    (data) => {
      const text = data?.choices?.[0]?.message?.content?.trim()
      return { value: text || null, text }
    },
  )
}
