import { resolveLlmConfig } from './config'

export async function chatJsonCompletion<T>(
  system: string,
  user: string,
  options?: { temperature?: number; maxTokens?: number },
): Promise<T | null> {
  const { apiKey, base, model } = resolveLlmConfig()
  if (!apiKey) return null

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
    if (!res.ok) return null
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[]
    }
    const raw = data.choices?.[0]?.message?.content
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}