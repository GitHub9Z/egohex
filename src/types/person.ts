import type { UserBadge } from '@/types/userBadge'
import type { PersonValue } from './value'

/** 人脉路径节点：实时名片头像；id 缺省表示「你」 */
export type RelationPathNode = {
  id?: string
  name: string
  image?: string
}

export type Person = {
  id: string
  name: string
  bio: string
  image: string
  location?: string
  /** 名片国家（用于国旗展示） */
  country?: string
  province?: string
  /** 城市，与 UserCard.location 一致 */
  regionCity?: string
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
  /** 引荐路径上的姓名（兼容旧 UI） */
  pathNames?: string[]
  /** 引荐路径节点（实时头像 + 可跳转） */
  pathNodes?: RelationPathNode[]
  /** 人脉质量 × 标签等级 → 总价值 */
  value?: PersonValue
}

export type SearchContext = Record<string, never>

export type SearchTurn = { role: 'user' | 'assistant'; text: string }

export type FindPeopleResponse = {
  people: Person[]
  matchedIds: string[]
  query: string
  /** 本轮成功后仍生效的筛选条件，及去掉人脉范围后的语义检索词。 */
  conditions?: string[]
  searchText?: string
  source: 'web' | 'local' | 'mock' | 'llm'
  message?: string
  intent?: string
  summary?: string
}

export type SearchFlowPhase = 'idle' | 'parse' | 'search' | 'rank' | 'done'
