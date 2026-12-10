import { getDb, mongoEnabled } from '@server/db/mongo'
import { resolveLlmConfig } from '@server/llm/config'
import { getUserCard } from '@server/profile/cardRepository'
import { listThreadMessages } from '@server/messages/repository'

export type BlogAgentConfig = { userId: string; enabled: boolean; updatedAt: string }

async function col() {
  const db = await getDb()
  return db.collection<BlogAgentConfig>('blog_agent_configs')
}

export async function getBlogAgentConfig(userId: string): Promise<BlogAgentConfig | null> {
  if (!mongoEnabled()) return null
  return (await col()).findOne({ userId })
}

export async function isBlogAgentEnabled(userId: string): Promise<boolean> {
  const cfg = await getBlogAgentConfig(userId)
  return cfg?.enabled ?? true
}

export async function setBlogAgentEnabled(userId: string, enabled: boolean): Promise<void> {
  if (!mongoEnabled()) throw new Error('未启用数据库')
  await (await col()).updateOne(
    { userId },
    { $set: { userId, enabled, updatedAt: new Date().toISOString() } },
    { upsert: true },
  )
}

type PostRow = {
  id: string
  type: string
  title?: string
  body?: string
  tags?: { category: string; tag: string }[]
  service?: { priceMin?: number; priceMax?: number; unit?: string; mode?: string; city?: string }
  visibility?: string
  createdAt: string
}

function bigrams(text: string): string[] {
  const clean = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
  if (clean.length < 2) return clean ? [clean] : []
  const set = new Set<string>()
  for (let i = 0; i < clean.length - 1; i++) set.add(clean.slice(i, i + 2))
  return [...set].slice(0, 24)
}

/** 用主页资料 + 公开博客做检索式代答 */
export async function generateBlogAgentReply(
  ownerId: string,
  visitorId: string,
  latestText: string,
): Promise<string | null> {
  const { apiKey, base, model } = resolveLlmConfig()
  if (!apiKey) return null
  const card = await getUserCard(ownerId)
  if (!card) return null
  const db = await getDb()
  const rows = await db
    .collection<PostRow>('posts')
    .find({ authorId: ownerId, deletedAt: { $exists: false }, visibility: 'public' })
    .sort({ createdAt: -1 })
    .limit(60)
    .toArray()

  const grams = bigrams(latestText)
  const scored = rows
    .map((p) => {
      const text = `${p.title ?? ''} ${p.body ?? ''} ${(p.tags ?? []).map((t) => t.tag).join(' ')}`.toLowerCase()
      const score = grams.reduce((sum, g) => sum + (text.includes(g) ? 1 : 0), 0)
      return { p, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)

  const profile = [
    `昵称：${card.displayName}`,
    card.role ? `角色：${card.role}` : '',
    card.bio ? `简介：${card.bio}` : '',
    card.tagGroups
      ? `标签：${Object.values(card.tagGroups).flat().slice(0, 10).join('、')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n')

  const knowledge = scored.length
    ? scored
        .map((x, i) => {
          const p = x.p
          const price =
            p.service?.priceMin != null
              ? `价格 ${p.service.priceMin}${p.service.priceMax ? `–${p.service.priceMax}` : ''}${p.service.unit ?? ''}`
              : ''
          return `${i + 1}. 《${p.title || '无标题'}》${price ? `（${price}）` : ''}\n${(p.body ?? '').slice(0, 500)}\n链接：/p/${p.id}`
        })
        .join('\n\n')
    : ''

  const system = [
    `你是「${card.displayName}」的 AI 助理，替本人在 EgoHex 上回复私信。用第一人称、口语、简短（<=120 字）。`,
    '只依据下面的主页资料和博客内容回答；没有依据就说不确定，并建议对方留言或看主页。',
    '如果引用了某篇博客，在回答末尾写「详见《标题》」。不要编造价格、经历或承诺。',
    `主页资料：\n${profile}`,
    knowledge ? `可引用的博客：\n${knowledge}` : '当前没有匹配的博客，回答尽量简短。',
  ].join('\n\n')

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
      body: JSON.stringify({ model, temperature: 0.6, max_tokens: 400, messages }),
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
