type ChatMessage = { role: 'user' | 'assistant'; content: string }

const BASE = 'https://api.coze.cn'

type CozeEnvelope<T> = { code?: number; msg?: string; data?: T }

async function cozeFetch<T>(path: string, apiKey: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
  })
  const body = (await res.json().catch(() => ({}))) as CozeEnvelope<T>
  if (!res.ok || (typeof body.code === 'number' && body.code !== 0)) {
    throw new Error(body.msg || `Coze HTTP ${res.status}`)
  }
  return body.data as T
}

/**
 * 最薄的 Coze 调用：非流式发起对话 → 轮询状态 → 取最后一条 answer。
 * 失败返回 null，由上层决定是否静默跳过。
 */
export async function cozeReply(input: {
  botId: string
  apiKey: string
  userId: string
  messages: ChatMessage[]
}): Promise<string | null> {
  if (!input.messages.length) return null
  try {
    const created = await cozeFetch<{ id: string; conversation_id: string; status: string }>(
      '/v3/chat',
      input.apiKey,
      {
        method: 'POST',
        body: JSON.stringify({
          bot_id: input.botId,
          user_id: input.userId,
          stream: false,
          auto_save_history: true,
          additional_messages: input.messages.map((m) => ({
            role: m.role,
            content: m.content,
            content_type: 'text',
          })),
        }),
      },
    )
    if (!created?.id || !created.conversation_id) return null

    let status = created.status
    const deadline = Date.now() + 18_000
    while (status !== 'completed' && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 800))
      const state = await cozeFetch<{ status: string }>(
        `/v3/chat/retrieve?conversation_id=${encodeURIComponent(created.conversation_id)}&chat_id=${encodeURIComponent(created.id)}`,
        input.apiKey,
      )
      status = state?.status ?? status
      if (status === 'failed' || status === 'requires_action') break
    }
    if (status !== 'completed') return null

    const list = await cozeFetch<{ data?: { bot_id?: string }[] } | { data?: unknown }>(
      `/v3/chat/message/list?conversation_id=${encodeURIComponent(created.conversation_id)}&chat_id=${encodeURIComponent(created.id)}`,
      input.apiKey,
    )
    const rows = Array.isArray(list)
      ? (list as { role?: string; type?: string; content?: string }[])
      : ((list as { data?: { role?: string; type?: string; content?: string }[] })?.data ?? [])
    const answer = [...rows]
      .reverse()
      .find((m) => m?.role === 'assistant' && m?.type === 'answer' && m?.content?.trim())
    return answer?.content?.trim().slice(0, 1200) ?? null
  } catch (e) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[coze] reply failed', e instanceof Error ? e.message : e)
    }
    return null
  }
}
