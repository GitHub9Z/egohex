import { TAG_CATEGORIES, type UserTagGroups } from '@/data/presetTags'
import {
  isVerifiedTag,
  TAG_LEVEL_MAX,
  type TagItemLevel,
  type TagItemMeta,
  type UserTagMeta,
  tagMetaKey,
} from '@/types/tagMeta'

export function defaultTagItemMeta(): TagItemMeta {
  return { level: 1, verified: false }
}

export function syncTagMeta(groups: UserTagGroups, existing?: UserTagMeta | null): UserTagMeta {
  const meta: UserTagMeta = {}
  for (const cat of TAG_CATEGORIES) {
    for (const tag of groups[cat]) {
      const key = tagMetaKey(cat, tag)
      meta[key] = existing?.[key] ?? defaultTagItemMeta()
    }
  }
  return meta
}

/** 认证博客通过后写入的等级：只升不降，并记下凭据博客 */
export function verifiedTagLevel(toLevel: number, postId: string): TagItemMeta {
  return {
    level: Math.min(TAG_LEVEL_MAX, Math.max(1, toLevel)) as TagItemLevel,
    verified: true,
    verifiedAt: new Date().toISOString(),
    source: 'verified',
    verifiedByPostId: postId,
  }
}

/** 标签维度得分：等级越高分越高，认证有加成 */
export function computeTagScoreFromMeta(meta: UserTagMeta): number {
  const items = Object.values(meta)
  if (!items.length) return 0
  let sum = 0
  for (const item of items) {
    sum += item.level * 14
    if (isVerifiedTag(item)) sum += 6 + item.level * 2
  }
  return Math.min(100, Math.round(sum / items.length + items.length * 2))
}

/** 人脉质量加成：高等级 + 认证标签拉动人脉分 */
/** 升级标签带来的「人脉价值」增量（与个人价值模型同源，去掉随机项） */
export function tagValueGain(before: UserTagMeta, after: UserTagMeta): number {
  const value = (meta: UserTagMeta) =>
    Math.min(100, 52 + networkBoostFromTagMeta(meta)) * 14 + computeTagScoreFromMeta(meta) * 11
  return Math.max(0, Math.round(value(after) - value(before)))
}

export function networkBoostFromTagMeta(meta: UserTagMeta): number {
  const items = Object.values(meta)
  if (!items.length) return 0
  const verified = items.filter((i) => isVerifiedTag(i))
  const avgLevel = items.reduce((a, i) => a + i.level, 0) / items.length
  return Math.min(22, Math.round(verified.length * 2.2 + avgLevel * 2.8))
}

export function aggregateTagLevel(meta: UserTagMeta): TagItemLevel {
  const items = Object.values(meta)
  if (!items.length) return 1
  const avg = items.reduce((a, i) => a + i.level, 0) / items.length
  if (avg >= 4.2) return 5
  if (avg >= 3.4) return 4
  if (avg >= 2.6) return 3
  if (avg >= 1.6) return 2
  return 1
}

export function demoTagMetaForShowcase(personId: string, groups: UserTagGroups): UserTagMeta {
  const meta: UserTagMeta = syncTagMeta(groups)
  let h = 0
  for (let i = 0; i < personId.length; i++) h = (Math.imul(31, h) + personId.charCodeAt(i)) | 0
  h = Math.abs(h)
  let idx = 0
  for (const cat of TAG_CATEGORIES) {
    for (const tag of groups[cat]) {
      const key = tagMetaKey(cat, tag)
      const level = ((h + idx * 7) % TAG_LEVEL_MAX) + 1
      const verified = (h + idx) % 3 !== 0
      meta[key] = {
        level: level as TagItemLevel,
        verified,
        verifiedAt: verified ? new Date().toISOString() : undefined,
        source: verified ? 'verified' : 'self',
      }
      idx++
    }
  }
  return meta
}