import type { TagCategory } from '@/data/presetTags'

/** 单标签等级 1–4，认证可提升 */
export type TagItemLevel = 1 | 2 | 3 | 4 | 5

export type TagItemMeta = {
  level: TagItemLevel
  /** 旧数据里「点一下就认证」也会是 true；是否真正认证以 source 为准 */
  verified: boolean
  verifiedAt?: string
  /** self：自评；verified：通过认证博客 + 好友背书升级 */
  source?: 'self' | 'verified'
  /** 指向让这个等级生效的认证博客，便于别人查看凭据 */
  verifiedByPostId?: string
}

/** 只有走过认证博客流程的等级才算「已认证」 */
export function isVerifiedTag(meta: TagItemMeta | undefined): boolean {
  return meta?.source === 'verified'
}

/** key = `${category}:${tagName}` */
export type UserTagMeta = Record<string, TagItemMeta>

export const TAG_LEVEL_MAX = 5 as const

export function tagMetaKey(category: TagCategory, tag: string): string {
  return `${category}:${tag}`
}

export function parseTagMetaKey(key: string): { category: TagCategory; tag: string } | null {
  const i = key.indexOf(':')
  if (i <= 0) return null
  const category = key.slice(0, i) as TagCategory
  if (category !== 'hobby' && category !== 'career' && category !== 'skill') return null
  return { category, tag: key.slice(i + 1) }
}