import { isLeafIndustry, POST_INDUSTRY_MIN_SIM, POST_INDUSTRY_REL_GAP } from '@/data/industryTaxonomy'
import { embedTexts, embeddingSpec } from '@server/search/embedding'
import { cosine, industryVectors } from './classify'

export type IndustrySemanticHit = { industryId: string; similarity: number }

export const INDUSTRY_QUERY_MAX = 60
const MAX_HITS = 8
/** 与发帖/名片向量归类同一门槛，避免搜得到却挂不上 */
const MIN_SIMILARITY = POST_INDUSTRY_MIN_SIM
const MAX_SPREAD = POST_INDUSTRY_REL_GAP
const QUERY_CACHE_MAX = 300
const queryCache = new Map<string, number[]>()

async function queryVector(text: string, model: string): Promise<number[] | null> {
  const key = `${model}|${text}`
  const cached = queryCache.get(key)
  if (cached) {
    queryCache.delete(key)
    queryCache.set(key, cached)
    return cached
  }
  const [vector] = (await embedTexts([text], { purpose: 'industry_search_query' })) ?? []
  if (!vector) return null
  queryCache.set(key, vector)
  if (queryCache.size > QUERY_CACHE_MAX) queryCache.delete(queryCache.keys().next().value!)
  return vector
}

/** 用行业向量做语义检索；返回 null 表示向量不可用，调用方只用关键词 */
export async function semanticIndustrySearch(query: string): Promise<IndustrySemanticHit[] | null> {
  const text = query.trim().slice(0, INDUSTRY_QUERY_MAX)
  const spec = embeddingSpec()
  if (!text || !spec) return null
  const [vector, vectors] = await Promise.all([queryVector(text, spec.model), industryVectors()])
  if (!vector || !vectors?.size) return null
  const ranked = [...vectors]
    .map(([industryId, industryVector]) => ({ industryId, similarity: cosine(vector, industryVector) }))
    .filter((row) => isLeafIndustry(row.industryId))
    .sort((a, b) => b.similarity - a.similarity)
  const floor = Math.max(MIN_SIMILARITY, (ranked[0]?.similarity ?? 0) - MAX_SPREAD)
  return ranked
    .filter((row) => row.similarity >= floor)
    .slice(0, MAX_HITS)
    .map((row) => ({ industryId: row.industryId, similarity: Math.round(row.similarity * 1000) / 1000 }))
}
