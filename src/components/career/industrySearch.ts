type Searchable = { industryId: string; name: string; path: string[]; order: number }

export type IndustrySearchHit<T> = {
  option: T
  /** 通过关键词命中时给出原词，用于说明为什么出现在结果里 */
  keyword: string | null
  /** 每个词都命中名称开头，融合语义结果时保持置顶 */
  strong: boolean
}

/** 过短的英文关键词（go、IT、AI）反向包含时噪声太大 */
function reversible(keyword: string): boolean {
  return keyword.length >= (/^[\x20-\x7e]+$/.test(keyword) ? 3 : 2)
}

function scoreToken(token: string, name: string, path: string[], keywords: string[]): { score: number; keyword: string | null } {
  if (name === token) return { score: 100, keyword: null }
  if (name.startsWith(token)) return { score: 80, keyword: null }
  if (name.includes(token)) return { score: 60, keyword: null }
  const lower = keywords.map((k) => [k, k.toLowerCase()] as const)
  const exact = lower.find(([, k]) => k === token)
  if (exact) return { score: 50, keyword: exact[0] }
  const partial = lower.find(([, k]) => k.includes(token))
  if (partial) return { score: 40, keyword: partial[0] }
  const contained = lower.find(([raw, k]) => reversible(raw) && token.includes(k))
  if (contained) return { score: 30, keyword: contained[0] }
  if (path.some((p) => p.toLowerCase().includes(token))) return { score: 20, keyword: null }
  return { score: 0, keyword: null }
}

/** 名称 > 关键词 > 上级路径；多个词需全部命中，同分时更细的行业优先 */
export function searchIndustries<T extends Searchable>(
  query: string,
  options: T[],
  keywordsOf: (industryId: string) => string[],
  limit = 30,
): IndustrySearchHit<T>[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!tokens.length) return []
  const hits: (IndustrySearchHit<T> & { score: number })[] = []
  for (const option of options) {
    const name = option.name.toLowerCase()
    const path = option.path.slice(0, -1)
    const keywords = keywordsOf(option.industryId)
    let score = 0
    let keyword: string | null = null
    let strong = true
    for (const token of tokens) {
      const hit = scoreToken(token, name, path, keywords)
      if (!hit.score) {
        score = 0
        break
      }
      score += hit.score
      keyword ??= hit.keyword
      strong &&= hit.score >= 80
    }
    if (score) hits.push({ option, keyword, strong, score })
  }
  hits.sort((a, b) => b.score - a.score || b.option.path.length - a.option.path.length || a.option.order - b.option.order)
  return hits.slice(0, limit).map(({ option, keyword, strong }) => ({ option, keyword, strong }))
}

const RRF_K = 8

/** 关键词与语义结果按倒数排名融合，两路都命中的排前；名称开头命中始终置顶 */
export function fuseIndustryHits<T extends Searchable>(
  lexical: IndustrySearchHit<T>[],
  semanticIds: string[],
  optionOf: (industryId: string) => T | undefined,
  limit = 30,
): IndustrySearchHit<T>[] {
  const merged = new Map<string, { hit: IndustrySearchHit<T>; score: number }>()
  lexical.forEach((hit, rank) => {
    merged.set(hit.option.industryId, { hit, score: (hit.strong ? 1 : 0) + 1 / (RRF_K + rank) })
  })
  semanticIds.forEach((industryId, rank) => {
    const current = merged.get(industryId)
    if (current) {
      current.score += 1 / (RRF_K + rank)
      return
    }
    const option = optionOf(industryId)
    if (option) merged.set(industryId, { hit: { option, keyword: null, strong: false }, score: 1 / (RRF_K + rank) })
  })
  return [...merged.values()].sort((a, b) => b.score - a.score).slice(0, limit).map(({ hit }) => hit)
}
