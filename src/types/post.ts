import type { TagCategory } from '@/data/presetTags'
import type { TagItemLevel } from '@/types/tagMeta'

/** 四种博客共用一张 posts 表，只是展示和附加字段不同 */
export type PostType = 'note' | 'tag_verify' | 'service_offer' | 'service_request'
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

export type PostDoc = {
  id: string
  authorId: string
  type: PostType
  visibility: PostVisibility
  title?: string
  body: string
  /** 正文格式：普通文本 / Markdown / HTML */
  format?: PostFormat
  images: string[]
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
  sponsor?: { id: string; name: string; logo: string }
}

export type ClientPost = Omit<PostDoc, 'deletedAt'> & {
  author: PostAuthor
  /** 转发原帖信息 */
  repost?: { id: string; body: string; format?: PostFormat; author: PostAuthor; relationDegree?: 1 | 2 | 3 }
  /** 认证博客：需要多少位好友背书 */
  requiredEndorsements?: number
  endorsers?: PostAuthor[]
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
  visibility?: PostVisibility
  title?: string
  body: string
  format?: PostFormat
  images?: string[]
  tags?: PostTagRef[]
  claim?: PostTagRef
  service?: Partial<ServiceInfo>
}

export type FeedMode = 'following' | 'discover' | 'author'

/** 升到第 N 级需要多少位直接好友背书：等级越高门槛越高 */
export function requiredEndorsementsFor(toLevel: number): number {
  if (toLevel <= 2) return 1
  if (toLevel === 3) return 2
  return 3
}

/** 认证申请有效期与失效后的冷却期 */
export const CLAIM_TTL_DAYS = 30
export const CLAIM_COOLDOWN_DAYS = 7
