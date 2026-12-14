import { getUserCard } from '@server/profile/cardRepository'
import { inferIndustry } from '@/data/industryTaxonomy'
import { embedTexts } from '@server/search/embedding'

export type CareerPostValue = { read: number; like: number; comment: number; similarity: number }

function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) { dot += a[i]! * b[i]!; na += a[i]! ** 2; nb += b[i]! ** 2 }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

/** 批量计算文章与用户画像的语义相关性，避免每张卡单独请求 */
export async function careerValuesForPosts(
  userId: string,
  posts: { id: string; body: string; title?: string; industryIds?: string[] }[],
): Promise<Map<string, CareerPostValue>> {
  const map = new Map<string, CareerPostValue>()
  if (!userId || !posts.length) return map
  const card = await getUserCard(userId)
  if (!card) return map
  const profile = [card.displayName, card.role, card.bio, card.scene, ...Object.values(card.tagGroups ?? {}).flat()].filter(Boolean).join(' · ').slice(0, 1600)
  const viewerIndustry = card.industryId || inferIndustry({ role: card.role, bio: card.bio, scene: card.scene, tags: Object.values(card.tagGroups ?? {}).flat() }).id
  let vectors: number[][] | null = null
  try { vectors = await embedTexts([profile, ...posts.map((p) => `${p.title ?? ''} ${p.body.slice(0, 1400)}`)]) } catch { vectors = null }
  posts.forEach((post, index) => {
    const sim = vectors?.[0] && vectors[index + 1] ? Math.max(0, cosine(vectors[0], vectors[index + 1]!)) : (post.industryIds?.[0] === viewerIndustry ? 0.62 : 0.18)
    const read = Math.max(1, Math.min(5, Math.round(1 + sim * 5)))
    map.set(post.id, { similarity: sim, read, like: read * 2, comment: read * 3 })
  })
  return map
}
