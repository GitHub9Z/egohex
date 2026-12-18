import type { UserTagGroups } from '@/data/presetTags'
import type { UserTagMeta } from '@/types/tagMeta'
import type { UserBadge } from '@/types/userBadge'
import type { ValuePanelStyle } from '@/types/valuePanelStyle'
import type { PersonValue } from './value'

export type Person = {
  id: string
  name: string
  role: string
  bio: string
  image: string
  location?: string
  /** 名片国家（用于国旗展示） */
  country?: string
  province?: string
  /** 城市，与 UserCard.location 一致 */
  regionCity?: string
  highlights?: string[]
  tagGroups?: UserTagGroups
  tagMeta?: UserTagMeta
  /** 后台身份标签 */
  badges?: UserBadge[]
  url?: string
  source?: 'web' | 'local' | 'mock'
  /** 公开账户：可被全网检索（非人脉池内） */
  visibility?: 'public'
  matchScore?: number
  matchReason?: string
  /** 相对「你」的人脉度数（理念对齐 egomax） */
  degree?: 1 | 2 | 3
  /** 已与当前登录用户建立一度（可私信） */
  canDm?: boolean
  /** 引荐路径上的姓名 */
  pathNames?: string[]
  /** 人脉质量 × 标签等级 → 总价值 */
  value?: PersonValue
  valuePanelStyle?: ValuePanelStyle
}

export type SearchContext = {
  attachmentNames?: string[]
}

export type SearchTurn = { role: 'user' | 'assistant'; text: string }

export type FindPeopleResponse = {
  people: Person[]
  matchedIds: string[]
  query: string
  source: 'web' | 'local' | 'mock' | 'llm'
  message?: string
  intent?: string
  summary?: string
}

export type SearchFlowPhase = 'idle' | 'parse' | 'search' | 'rank' | 'done'