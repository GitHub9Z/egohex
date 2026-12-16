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

export type IndustryEventWitness = {
  id: string
  name: string
  image?: string
}

export type IndustryEvent = {
  id: string
  title: string
  eventType: IndustryEventType
  eventDate: string
  timePrecision: 'day' | 'month' | 'quarter' | 'year' | 'inferred'
  summary: string
  entities: string[]
  affectedRoles: string[]
  industryId: string
  industryName?: string
  firstWitness: IndustryEventWitness | null
  evidenceCount: number
  viewCount: number
  confidence: number
  createdAt: string
}

export type EventEvidence = {
  postId: string
  authorId: string
  authorName: string
  role: 'first' | 'co'
  quote: string
  createdAt: string
}

export type EventPost = {
  role: 'first' | 'co'
  quote: string
  post: ClientPost
}

export type IndustryEventDetail = IndustryEvent & {
  evidence: EventEvidence[]
  /** 当前观看者可见的相关帖子，按证据先后排列 */
  posts: EventPost[]
  witnessInfluence: number
}

export type IndustryTrendPoint = {
  date: string
  months: number
  replacementPct: number
}
