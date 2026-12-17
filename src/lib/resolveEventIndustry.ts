import {
  industriesRelated,
  industryIdPath,
  industryNode,
  inferIndustry,
  isIndustryId,
} from '@/data/industryTaxonomy'

/** 单独出现时不足以定行业的宽泛词 */
const WEAK_INDUSTRY_KEYWORDS = new Set([
  '开发', '软件', '科技', '互联网', 'it', '工程师', 'engineer', '研发', '技术', '项目',
])

function eventText(input: { title: string; summary: string; entities: string[] }): string {
  return [input.title, input.summary, ...input.entities].join(' ')
}

/** 事件正文是否命中该行业自身关键词（不含祖先，避免「开发」等大词误伤） */
export function industryKeywordHit(industryId: string, text: string): boolean {
  const node = industryNode(industryId)
  if (!node) return false
  const lower = text.toLowerCase()
  return node.keywords.some((k) => lower.includes(k.toLowerCase()))
}

function strongInferredId(text: string, entities: string[]): string | null {
  const inferred = inferIndustry({ bio: text, tags: entities })
  if (inferred.id === 'other' || inferred.confidence < 0.5) return null
  const strong = inferred.matched.filter((m) => !WEAK_INDUSTRY_KEYWORDS.has(m.toLowerCase()))
  return strong.length ? inferred.id : null
}

/** 按事件正文定行业，避免多主题日报把无关事件挂到发帖行业 */
export function resolveEventIndustry(input: {
  llmIndustryId?: string
  title: string
  summary: string
  entities: string[]
  postIndustryIds?: string[]
}): string | null {
  const text = eventText(input)
  const postIndustry = (input.postIndustryIds ?? []).find((id) => isIndustryId(id) && id !== 'other') ?? null
  const llmId = isIndustryId(input.llmIndustryId) && input.llmIndustryId !== 'other' ? input.llmIndustryId : null
  const inferredId = strongInferredId(text, input.entities)

  let contentId = llmId
  if (llmId && inferredId && !industriesRelated(llmId, inferredId)) {
    contentId = inferredId
  } else if (!contentId) {
    contentId = inferredId
  }

  if (contentId) {
    if (postIndustry && industriesRelated(contentId, postIndustry)) {
      const contentHit = industryKeywordHit(contentId, text)
      const postHit = industryKeywordHit(postIndustry, text)
      if (contentHit && !postHit) return contentId
      if (postHit && !contentHit) return postIndustry
      if (contentHit && postHit) {
        return industryIdPath(contentId).length >= industryIdPath(postIndustry).length ? contentId : postIndustry
      }
      return contentId
    }
    return contentId
  }

  if (postIndustry && industryKeywordHit(postIndustry, text)) return postIndustry
  return null
}
