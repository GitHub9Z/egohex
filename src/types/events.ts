import type { ClientPost } from './post'

export type IndustryEventType =
  | 'policy'
  | 'technology'
  | 'product'
  | 'capital'
  | 'organization'
  | 'regulation'
  | 'market'
  | 'other'

/** 话题的首发作者，获得这个话题的 Star */
export type StarOwner = {
  id: string
  name: string
  image?: string
}

export type IndustryEvent = {
  /** Frozen at creation. Older first reports paid one spark. */
  firstReportSparks?: number
  id: string
  title: string
  eventType: IndustryEventType
  eventDate: string
  timePrecision: 'day' | 'month' | 'quarter' | 'year' | 'inferred'
  summary: string
  entities: string[]
  affectedRoles: string[]
  /** 该事件让行业寿命增减的月数，正数为延缓 AI 替代 */
  impactMonths: number
  /** 主行业用于寿命计算，industryIds 是时间轴检索范围，旧记录仅有主行业。 */
  industryId: string
  industryIds?: string[]
  industryName?: string
  starOwner: StarOwner | null
  /** 相关博客数 */
  evidenceCount: number
  viewCount: number
  confidence: number
  createdAt: string
  /** 话题影响力：按证据生效期分摊的博客收益之和 */
  topicInfluence: number
}

export type EventEvidence = {
  postId: string
  authorId: string
  authorName: string
  /** first 是拿到 Star 的首帖，co 是后来加入话题的相关博客 */
  role: 'first' | 'co'
  quote: string
  createdAt: string
}

/** 博客卡片上的极简事件摘要（列表/详情 hydrate 附带） */
export type PostLinkedEvent = {
  id: string
  title: string
  eventType: IndustryEventType
  eventDate: string
  timePrecision: IndustryEvent['timePrecision']
  industryId: string
  industryIds?: string[]
  industryName?: string
  role: EventEvidence['role']
}

export type EventPost = {
  role: 'first' | 'co'
  quote: string
  post: ClientPost
}

export type IndustryEventDetail = IndustryEvent & {
  evidence: EventEvidence[]
  /** 当前观看者可见的相关博客，按加入话题的先后排列 */
  posts: EventPost[]
  /** Star Owner 从这个话题获得的分红 */
  starDividend: number
}

export type MyStarItem = {
  event: IndustryEvent
  /** Star 首帖里支撑这个话题的原文 */
  quote: string
  postId: string
  dividend: number
}

export type IndustryTrendPoint = {
  date: string
  months: number
  /** 由该事件引起的拐点；起点和今天没有 */
  eventId?: string
}
