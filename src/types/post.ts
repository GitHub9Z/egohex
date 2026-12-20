import type { PublicPet } from '@/lib/pixelPet'
import type { TagCategory } from '@/data/presetTags'
import type { PostLinkedEvent } from '@/types/events'
import type { TagItemLevel } from '@/types/tagMeta'
import type { UserBadge } from '@/types/userBadge'

/** 四种博客共用一张 posts 表，只是展示和附加字段不同 */
export type PostType = 'note' | 'tag_verify' | 'service_offer' | 'service_request'
/** 博客与小游戏共用 posts 表；小游戏的答案只在服务端保存 */
export type PostKind = 'blog' | 'game' | 'find_people'
export type GameType = 'turtle_soup' | 'semantic_word' | 'twenty_questions'

export type VideoInfo = {
  url: string
  width?: number
  height?: number
  duration?: number
}

export const GAME_TYPES: GameType[] = ['turtle_soup', 'semantic_word', 'twenty_questions']
export type PostVisibility = 'public' | 'friends'
export type PostFormat = 'text' | 'markdown' | 'html'
export type ClaimStatus = 'pending' | 'approved' | 'expired'
export type ServiceMode = 'online' | 'offline' | 'both'
export type ServiceStatus = 'open' | 'closed'

export const POST_TYPES: PostType[] = ['note', 'tag_verify', 'service_offer', 'service_request']

export type PostTagRef = { category: TagCategory; tag: string }

export type TagClaim = PostTagRef & {
  fromLevel: TagItemLevel
  toLevel: TagItemLevel
  status: ClaimStatus
  endorsementCount: number
  /** 升级带来的人脉价值增量，发布时写入 */
  valueGain?: number
}

export type ServiceInfo = {
  priceMin?: number
  priceMax?: number
  /** 例如「元/小时」「元/次」；空表示面议 */
  unit?: string
  mode: ServiceMode
  city?: string
  /** 仅招募：截止日期 YYYY-MM-DD */
  deadline?: string
  status: ServiceStatus
}

export type GamePublic = {
  type: GameType
  title: string
  prompt: string
  hint?: string
  category?: string
}

/** 服务端字段；hydratePosts 必须剔除 answer */
export type GameDoc = GamePublic & { answer: string }

export type PostDoc = {
  id: string
  authorId: string
  type: PostType
  kind?: PostKind
  game?: GameDoc
  visibility: PostVisibility
  title?: string
  body: string
  /** 正文格式：普通文本 / Markdown / HTML */
  format?: PostFormat
  images: string[]
  video?: VideoInfo
  tags: PostTagRef[]
  tagClaim?: TagClaim
  service?: ServiceInfo
  /** 转发原帖 id */
  repostOf?: string
  /** 正文+图片内容指纹，用于防重复刷屏 */
  contentHash?: string
  /** 由自动化任务生成时标记来源，前端据此显示「由 EgoHex 自动化任务生成」 */
  automation?: { kind: 'persona_digest' | 'user_task' | 'api'; taskId?: string; source?: string }
  /** 正文引用的来源卡片；渲染时用卡片替代正文里的裸链接 */
  linkCards?: LinkCard[]
  /** 自动识别的细分行业 id，用于本行业信息流 */
  industryIds?: string[]
  /** 服务端写入本次公开正文的时间，不使用 API 指定的展示日期。 */
  publicRevisionAt?: string
  industryScores?: { id: string; similarity: number }[]
  eventIndustryIds?: string[]
  industryWork?: {
    id: string
    status: 'pending' | 'running' | 'retry' | 'failed' | 'complete' | 'no_event' | 'withdrawn'
    attempts: number
    next?: Date
    token?: string
    historical?: boolean
    edited: boolean
    classify: boolean
    reason?: string
    model?: string
    version?: string
  }
  /** 发布时与已有内容的相似度；仅服务端计算 */
  similarity?: { postId: string; score: number }
  /** 找人帖匹配到的用户 id（发布时算一次，资料变更时追加） */
  findMatchIds?: string[]
  /** 匹配快照时间，用于历史找人帖懒补齐 */
  findMatchesAt?: string
  likeCount: number
  commentCount: number
  /** 去重后的阅读人数 */
  viewCount?: number
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

/** 正文里引用到的链接卡片：标题、站点、摘要都来自当时的搜索结果 */
export type LinkCard = { url: string; title: string; site: string; description?: string; image?: string }

export type PostAuthor = {
  id: string
  name: string
  image: string
  bio?: string
  role?: string
  /** 作者细分行业名，用于简介行 */
  industryName?: string
  /** 后台配置的身份标签 */
  badges?: UserBadge[]
}

export type ClientPost = Omit<PostDoc, 'deletedAt' | 'game' | 'similarity' | 'industryWork' | 'publicRevisionAt' | 'industryScores' | 'eventIndustryIds'> & {
  kind?: PostKind
  game?: GamePublic
  author: PostAuthor
  authorPet?: PublicPet
  /** 仅在行业流返回，作者命中不改写内容标签。 */
  industryMatch?: 'content' | 'author'
  industryPending?: boolean
  /** 转发原帖信息 */
  repost?: { id: string; body: string; format?: PostFormat; author: PostAuthor; relationDegree?: 1 | 2 | 3 }
  /** 找人帖的人：前 findSignupCount 位是报名/引荐（按报名先后），其余是系统推荐 */
  findMatches?: PostAuthor[]
  findSignupCount?: number
  /** 认证博客：需要多少位好友背书 */
  requiredEndorsements?: number
  endorsers?: PostAuthor[]
  /** 关联的行业事件（有则展示极简事件卡） */
  events?: PostLinkedEvent[]
  viewer: {
    liked: boolean
    endorsed: boolean
    canEndorse: boolean
    canContact: boolean
    isAuthor: boolean
  }
}

export type ClientComment = {
  id: string
  postId: string
  author: PostAuthor
  replyTo: { id: string; name: string } | null
  body: string
  createdAt: string
  canDelete: boolean
  likeCount: number
  liked: boolean
}

export type CreatePostInput = {
  type: PostType
  kind?: PostKind
  /** 小游戏配置：内容由服务端生成，答案不会回传客户端 */
  game?: { type: GameType; topic?: string }
  visibility?: PostVisibility
  title?: string
  body?: string
  format?: PostFormat
  images?: string[]
  video?: VideoInfo
  tags?: PostTagRef[]
  claim?: PostTagRef
  service?: Partial<ServiceInfo>
}

export type FeedMode = 'following' | 'discover' | 'author' | 'industry'

/** 升到第 N 级需要多少位直接好友背书：等级越高门槛越高 */
export function requiredEndorsementsFor(toLevel: number): number {
  if (toLevel <= 2) return 1
  if (toLevel === 3) return 2
  return 3
}

/** 认证申请有效期与失效后的冷却期 */
export const CLAIM_TTL_DAYS = 30
export const CLAIM_COOLDOWN_DAYS = 7
