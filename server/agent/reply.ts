import { resolveLlmConfig } from '@server/llm/config'
import { getUserCard } from '@server/profile/cardRepository'
import { getGrant } from '@server/feishu/oauth'
import { searchChunks } from '@server/feishu/knowledge'
import { listThreadMessages } from '@server/messages/repository'

/** 主 Agent 跑在平台：飞书只提供知识片段，生成用平台 LLM */
export async function generateFeishuAgentReply(
  ownerId: string,
  visitorId: string,
  latestText: string,
): Promise<string | null> {
  const { apiKey, base, model } = resolveLlmConfig()
  if (!apiKey) return null
  const card = await getUserCard(ownerId)
  const name = (card?.displayName || '对方').trim()
  const role = (card?.role || '').trim()
  const bio = (card?.bio || '').trim()
  const chunks = await searchChunks(ownerId, latestText, 5)

  const system = [
    `你是「${name}」${role ? `，${role}` : ''}，现在在 EgoHex 上替本人回复私信。`,
    bio ? `你的简介：${bio}` : '',
    '要求：第一人称、口语、简短（不超过 120 字）；不要自称 AI，不要提“知识库”“检索”。',
    chunks.length
      ? '下面是从你飞书知识库检索到的资料，回答优先依据它；资料没有覆盖或不确定时，坦白说不确定，并建议对方留言或约时间细聊，不要编造。'
      : '没有可用资料时按你的角色经验回答，不确定就直说。',
    chunks.length
      ? `资料：\n${chunks
          .map((c, i) => `${i + 1}. 《${c.title}》\n${c.content.slice(0, 500)}`)
          .join('\n\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n')

  const history = await listThreadMessages(ownerId, visitorId, 8)
  const messages = [
    { role: 'system' as const, content: system },
    ...history.map((m) => ({
      role: m.senderId === ownerId ? ('assistant' as const) : ('user' as const),
      content: m.body,
    })),
    { role: 'user' as const, content: latestText },
  ]

  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, temperature: 0.6, max_tokens: 420, messages }),
      signal: AbortSignal.timeout(25_000),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    const text = data.choices?.[0]?.message?.content?.trim()
    return text ? text.slice(0, 800) : null
  } catch {
    return null
  }
}

export async function hasAgent(ownerId: string): Promise<boolean> {
  return Boolean(await getGrant(ownerId))
}
