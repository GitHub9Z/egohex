import { embedTexts, embeddingSpec, type EmbedOptions } from '@server/search/embedding'
import { cosine, industryVectors } from './classify'
import {
  INDUSTRIES, POST_INDUSTRY_MIN_SIM, isLeafIndustry, pickIndustryHits, type RankedIndustry,
} from '@/data/industryTaxonomy'
import type { IndustryEvent } from '@/types/events'
import { eventIndustryCandidates } from '@/lib/resolveEventIndustry'

export type Fact = Pick<IndustryEvent, 'title' | 'summary' | 'entities' | 'eventType' | 'eventDate' | 'timePrecision'>
export type FactVector = { model: string; version: string; vector: number[] }
export type Match = {
  industries: RankedIndustry[]
  source: 'vector' | 'post'
  signature?: FactVector
}

export function normalizeFactText(text: string): string {
  return text.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
}

// An event must have at least one verifiable six-character quotation.
export const MIN_EVIDENCE = 6

export function supportsQuote(body: string, quote: string) {
  if (!body || !quote) return false
  const text = normalizeFactText(quote)
  const compact = (s: string) => s.replace(/\s+/g, '')
  return text.length >= MIN_EVIDENCE && compact(body).includes(compact(quote))
}

/** 既有博客最多 5000 字，按最长 1500 字、相邻 120 字重叠分段，整篇只发一次批量向量请求。 */
export function postPassages(post: { title?: string; body: string; tags?: string[] }): string[] {
  const heading = [post.title, ...(post.tags ?? [])].filter(Boolean).join(' ')
  const body = post.body.slice(0, 5000)
  const passages: string[] = []
  for (let pos = 0; ; pos += 1380) {
    const text = [heading, body.slice(pos, pos + 1500)].filter(Boolean).join('\n').trim()
    if (text) passages.push(text)
    if (pos + 1500 >= body.length) break
  }
  return passages
}

const leafCount = INDUSTRIES.filter(node => node.id !== 'other' && isLeafIndustry(node.id)).length

async function embedIndustryTexts(texts: string[], options: EmbedOptions) {
  const spec = embeddingSpec()
  if (!spec || !texts.length) return null
  const queries = await embedTexts(texts, options)
  if (!queries || queries.length !== texts.length || queries.some(q =>
    !q?.length || q.length !== queries[0]!.length || !q.every(Number.isFinite) || !q.some(n => n !== 0))) return null
  const vectors = await industryVectors()
  if (!vectors?.size) return null
  const leaves = [...vectors].filter(([id, v]) =>
    id !== 'other' && isLeafIndustry(id) && v.length === queries[0]!.length)
  // 行业库只加载了一部分时不能认定内容无匹配，否则补算可能清掉原有标签。
  if (leaves.length !== leafCount) return null
  const hitsFor = (query: number[]) => pickIndustryHits(leaves
    .map(([id, vector]) => ({ id, similarity: cosine(query, vector) }))
    .sort((a, b) => b.similarity - a.similarity))
  return { spec, queries, leaves, hitsFor }
}

/** null = 服务不可用，[] = 向量计算成功但无有效行业。 */
export async function rankPostIndustries(
  post: { title?: string; body: string; tags?: string[] },
  options: EmbedOptions,
): Promise<RankedIndustry[] | null> {
  const texts = postPassages(post)
  if (!texts.length) return []
  const batch = await embedIndustryTexts(texts, options).catch(() => null)
  if (!batch) return null
  // 每段独立比较相对分差，避免开头的强命中压掉结尾的另一个行业。
  const hits = new Map<string, number>()
  for (const query of batch.queries) {
    for (const hit of batch.hitsFor(query)) {
      hits.set(hit.id, Math.max(hits.get(hit.id) ?? 0, hit.similarity))
    }
  }
  return [...hits].sort((a, b) => b[1] - a[1]).map(([id, similarity]) => ({ id, similarity }))
}

export async function classifyPostIndustries(post: Parameters<typeof rankPostIndustries>[0], options: EmbedOptions) {
  const hits = await rankPostIndustries(post, options)
  return hits?.map(h => h.id) ?? null
}

/** 事件与证据分别编码。正文行业提供候选，不把文章顺带提及的背景自动挂到事件上。 */
export async function matchEventIndustries(
  fact: Pick<Fact, 'title' | 'summary' | 'entities'>,
  quote: string,
  postIndustryIds: string[],
  postId: string,
): Promise<Match> {
  const ids = new Set(eventIndustryCandidates(postIndustryIds))
  const text = [fact.title, fact.summary, ...(fact.entities ?? [])].join('\n').slice(0, 1000)
  const batch = await embedIndustryTexts([text, quote.slice(0, 500)], {
    purpose: 'event_industry_vector', meta: { postId },
  }).catch(() => null)
  // 兼容只读诊断的候选提示，写入方必须等向量恢复后再正式建档。
  if (!batch) return { source: 'post', industries: [...ids].slice(0, 1).map(id => ({ id, similarity: 0 })) }
  const [event, evidence] = batch.queries
  // 两段各自与同一行业接近，仍可能互相无关，先验证事实与原句。
  if (cosine(event!, evidence!) < POST_INDUSTRY_MIN_SIM) return { source: 'vector', industries: [] }
  const independent = new Set(batch.hitsFor(event!).map(hit => hit.id))
  const supported = new Set(batch.hitsFor(evidence!).map(hit => hit.id))
  const ranked: RankedIndustry[] = []
  for (const [id, vector] of batch.leaves) {
    if (!ids.has(id) && (!independent.has(id) || !supported.has(id))) continue
    const a = cosine(event!, vector)
    const b = cosine(evidence!, vector)
    if (Math.min(a, b) < POST_INDUSTRY_MIN_SIM) continue
    // 全行业双重匹配，未入选正文标签也可通过独立证据补充。
    ranked.push({ id, similarity: (a + b) / 2 })
  }
  ranked.sort((a, b) => b.similarity - a.similarity || Number(ids.has(b.id)) - Number(ids.has(a.id)))
  return {
    source: 'vector',
    industries: pickIndustryHits(ranked),
    signature: { ...batch.spec, vector: event! },
  }
}

/** 仅保留有有效证据的行业，原主行业有支持时优先。 */
export function timelineIndustries(primary: string, groups: RankedIndustry[][]): string[] {
  const scores = new Map<string, number>()
  for (const group of groups) {
    for (const { id, similarity } of group) {
      if (id !== 'other' && isLeafIndustry(id) && similarity >= POST_INDUSTRY_MIN_SIM) {
        scores.set(id, Math.max(scores.get(id) ?? 0, similarity))
      }
    }
  }
  const related = [...scores].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
  const ids = related.map(([id]) => id)
  return ids.includes(primary) ? [primary, ...ids.filter(id => id !== primary)] : ids
}

function versions(title: string) {
  return title.match(/\d+(?:\.\d+)*/g)?.join(',') ?? ''
}

export function factKey(fact: Fact) {
  const title = normalizeFactText(fact.title)
  const entities = (fact.entities ?? []).map(normalizeFactText).filter(Boolean)
  // 通用标题（如「发布年度报告」）需要附上主体，避免两家公司被合成一个事件。
  const subject = entities.some(name => title.includes(name)) ? '' : entities[0] ?? ''
  return `fact|${fact.eventDate}|${subject}|${title}|${versions(fact.title)}`
}

/** 同日同标题跨行业防重；改写须时间、类型、实体同时相符，避免同公司多次发布串档。 */
export function factSimilarity(a: Fact, b: Fact, va?: FactVector, vb?: FactVector): number {
  if (factKey(a) === factKey(b)) return 1
  const inferred = a.timePrecision === 'inferred' || b.timePrecision === 'inferred'
  const days = Math.abs(Date.parse(a.eventDate) - Date.parse(b.eventDate)) / 86400000
  if (!Number.isFinite(days) || days > (inferred ? 3 : 0) || a.eventType !== b.eventType) return 0
  const entities = new Set((a.entities ?? []).map(normalizeFactText).filter(Boolean))
  const others = new Set((b.entities ?? []).map(normalizeFactText).filter(Boolean))
  const common = [...others].filter(name => entities.has(name))
  if (!common.length || (entities.size > common.length && others.size > common.length)) return 0
  if (versions(a.title) !== versions(b.title)) return 0
  // Similar embeddings from the same publisher are common in a product roundup.
  // Require a shared detail beyond the organisation and generic launch verbs.
  const sharedSubject = common.some(name =>
    normalizeFactText(a.title).includes(name) && normalizeFactText(b.title).includes(name))
  if (sharedSubject && normalizeFactText(a.title) !== normalizeFactText(b.title)) {
    const details = (fact: Fact) => {
      let text = normalizeFactText(fact.title)
      for (const entity of common) text = text.replaceAll(entity, ' ')
      text = text.replace(/正式|宣布|发布|推出|上线|启用|完成|公司|集团|系统|平台|产品|技术|服务|今日|最新|全球|首个/g, ' ')
      return new Set(text.split(/\s+/).flatMap(word => Array.from({ length: word.length - 1 }, (_, i) => word.slice(i, i + 2))))
    }
    const left = details(a)
    const right = details(b)
    if (left.size && right.size && ![...right].some(token => left.has(token))) return 0
  }
  if (va && vb && va.model === vb.model && va.version === vb.version && va.vector.length === vb.vector.length) {
    const similarity = cosine(va.vector, vb.vector)
    return similarity >= 0.9 ? similarity : 0
  }
  // 缺少同版本向量时仅接受同标题，不能靠作者、行业或同一个实体猜测。
  return normalizeFactText(a.title) === normalizeFactText(b.title) ? 0.95 : 0
}
