import { getUserCard } from '@server/profile/cardRepository'
import { findUserById } from '@server/auth/store'
import { buildAiPersonaSystemPrompt } from '@server/llm/buildAiPersonaSystemPrompt'
import { resolveLlmConfig } from '@server/llm/config'
import { sanitizeAiReplyBody } from '@server/llm/sanitizeAiReply'
import { listThreadMessages, type DmMessage } from './repository'
import { randomUUID } from 'node:crypto'

function fallbackReply(name: string, reason: string): string {
  if (process.env.NODE_ENV !== 'production') {
    console.warn(`[aiDmReply] 使用兜底话术（未走大模型）: ${reason} · 人设=${name}`)
  }
  const lines = [
    '看到了，你方便先说下眼下最想搞定的一件事吗？',
    '嗯，你这个场景我大概懂一点，能多讲两句你们现在卡在哪吗？',
    '有意思，你更想先聊落地节奏还是资源对接？',
  ]
  return lines[Math.abs(hash(name)) % lines.length]!
}

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return h
}

export async function generateAiPersonaReply(
  humanUserId: string,
  aiPeerId: string,
  latestUserText: string,
): Promise<string | null> {
  const card = await getUserCard(aiPeerId)
  if (!card?.isAiPersona) return null

  const human = await findUserById(humanUserId)
  const humanName = human?.displayName?.trim() || '朋友'

  const recent = await listThreadMessages(humanUserId, aiPeerId, 16)
  const history = recent.map((m) => ({
    role: m.senderId === aiPeerId ? ('assistant' as const) : ('user' as const),
    content: m.body,
  }))

  const personaName = card.displayName
  const systemContent = buildAiPersonaSystemPrompt(card, humanName)

  const { apiKey, base, model } = resolveLlmConfig()
  if (!apiKey) {
    return fallbackReply(personaName, '未配置 DM_LLM_API_KEY / PROFILE_LLM_API_KEY')
  }

  const messages = [
    { role: 'system' as const, content: systemContent },
    ...history.slice(-12),
    { role: 'user' as const, content: latestUserText },
  ]

  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.68,
        max_tokens: 320,
        messages,
      }),
    })
    if (!res.ok) {
      const errBody = await res.text().catch(() => '')
      return fallbackReply(personaName, `接口 HTTP ${res.status}${errBody ? ` ${errBody.slice(0, 120)}` : ''}`)
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[]
    }
    const text = data.choices?.[0]?.message?.content?.trim()
    if (!text || text.length < 2) return fallbackReply(personaName, '模型返回为空')
    const cleaned = sanitizeAiReplyBody(text, personaName)
    return (cleaned || text).slice(0, 1200)
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'network error'
    return fallbackReply(personaName, msg)
  }
}

export function draftAiMessage(aiPeerId: string, pair: { userLow: string; userHigh: string }, body: string): DmMessage {
  return {
    id: randomUUID(),
    userLow: pair.userLow,
    userHigh: pair.userHigh,
    kind: 'direct',
    senderId: aiPeerId,
    body,
    createdAt: new Date().toISOString(),
    ai: true,
  }
}