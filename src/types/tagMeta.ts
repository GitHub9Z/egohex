import type { TagCategory } from '@/data/presetTags'

/** 单标签等级 1–4，认证可提升 */
export type TagItemLevel = 1 | 2 | 3 | 4

export type TagItemMeta = {
  level: TagItemLevel
  verified: boolean
  verifiedAt?: string
}

/** key = `${category}:${tagName}` */
export type UserTagMeta = Record<string, TagItemMeta>

export const TAG_LEVEL_MAX = 4 as const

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