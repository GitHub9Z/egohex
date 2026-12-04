import type { Person } from '@/types/person'
import { chatJsonCompletion } from '@server/llm/chatJson'
import { flattenTagGroups } from '@/data/presetTags'

type RerankPayload = {
  rankings?: { id: string; score: number; reason: string }[]
}

function candidateBlurb(p: Person): string {
  const tags = p.tagGroups ? flattenTagGroups(p.tagGroups).slice(0, 12) : (p.highlights ?? []).slice(0, 8)
  const loc = [p.country, p.province, p.regionCity ?? p.location].filter(Boolean).join('·')
  return [
    `id: ${p.id}`,
    `name: ${p.name}`,
    `role: ${p.role}`,
    `bio: ${p.bio.slice(0, 160)}`,
    loc ? `region: ${loc}` : '',
    tags.length ? `tags: ${tags.join(', ')}` : '',
    p.degree != null ? `degree: ${p.degree}` : p.visibility === 'public' ? 'public: yes' : '',
  ]
    .filter(Boolean)
    .join('\n')
}

const SYSTEM_ZH = `你是 EgoHex 人脉推荐排序助手。根据用户需求，对候选人列表重新打分排序。
只能使用列表里出现的 id，禁止编造新人。
输出 JSON：{ "rankings": [ { "id": "...", "score": 0-100, "reason": "中文一句，说明为何匹配，引用对方角色/标签/地区中的事实" } ] }
返回最多 10 条，按 score 降序。reason 勿提及 AI 或虚拟人设。`

export async function rerankFindCandidates(
  query: string,
  intentSummary: string,
  candidates: Person[],
): Promise<Map<string, { score: number; reason: string }> | null> {
  if (candidates.length === 0) return null
  const slice = candidates.slice(0, 20)
  const allowed = new Set(slice.map((p) => p.id))

  const parsed = await chatJsonCompletion<RerankPayload>(
    SYSTEM_ZH,
    JSON.stringify({
      query,
      intent: intentSummary,
      candidates: slice.map(candidateBlurb),
    }),
    { temperature: 0.25, maxTokens: 1400 },
  )

  if (!parsed?.rankings?.length) return null

  const map = new Map<string, { score: number; reason: string }>()
  for (const row of parsed.rankings) {
    if (!row.id || !allowed.has(row.id)) continue
    const score = Math.max(0, Math.min(100, Math.round(Number(row.score) || 0)))
    const reason = String(row.reason ?? '').trim().slice(0, 200)
    if (!reason) continue
    map.set(row.id, { score, reason })
  }
  return map.size > 0 ? map : null
}