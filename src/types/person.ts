import type { PersonValue } from './value'

export type Person = {
  id: string
  name: string
  role: string
  bio: string
  image: string
  location?: string
  highlights?: string[]
  url?: string
  source?: 'web' | 'local' | 'mock'
  matchScore?: number
  matchReason?: string
  /** 相对「你」的人脉度数（理念对齐 egomax） */
  degree?: 1 | 2 | 3
  /** 引荐路径上的姓名 */
  pathNames?: string[]
  /** 人脉质量 × 标签等级 → 总价值 */
  value?: PersonValue
}

export type SearchContext = {
  attachmentNames?: string[]
}

export type FindPeopleResponse = {
  people: Person[]
  matchedIds: string[]
  query: string
  source: 'web' | 'local' | 'mock'
  message?: string
  intent?: string
  summary?: string
}

export type SearchFlowPhase = 'idle' | 'parse' | 'search' | 'rank' | 'done'