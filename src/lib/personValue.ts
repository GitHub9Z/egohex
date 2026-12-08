import { buildPersonDisplay } from './personDisplay'
import {
  aggregateTagLevel,
  computeTagScoreFromMeta,
  networkBoostFromTagMeta,
} from '@/lib/tagMeta'
import type { Person } from '@/types/person'
import type { UserTagMeta } from '@/types/tagMeta'
import type { PersonValue, TagLevel } from '@/types/value'

const TAG_LEVEL_NAMES: Record<TagLevel, string> = {
  1: '初级',
  2: '中级',
  3: '高级',
  4: '资深',
  5: '大师',
}

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

function tagLevelFromPerson(person: Person): { level: TagLevel; score: number } {
  const display = buildPersonDisplay(person)
  const richness = display.tags.length + (person.highlights?.length ?? 0)
  const depth =
    (person.bio.length > 48 ? 1 : 0) +
    (person.role.length > 6 ? 1 : 0) +
    (richness >= 4 ? 2 : richness >= 2 ? 1 : 0)

  let level: TagLevel = 1
  if (richness >= 5 || depth >= 3) level = 4
  else if (richness >= 3 || depth >= 2) level = 3
  else if (richness >= 1) level = 2

  const score = clamp(28 + level * 18 + (hash(person.id) % 12), 0, 100)
  return { level, score }
}

function networkQualityFromPerson(person: Person, tagMeta?: UserTagMeta | null): number {
  const degree = person.degree ?? (hash(person.id) % 3) + 1
  const degreeBase = degree === 1 ? 78 : degree === 2 ? 58 : 42
  const matchBoost = (person.matchScore ?? 50) * 0.22
  const jitter = (hash(person.id + 'nq') % 11) - 5
  const tagBoost = tagMeta ? networkBoostFromTagMeta(tagMeta) : 0
  return clamp(Math.round(degreeBase + matchBoost + jitter + tagBoost), 0, 100)
}

/** 总价值：人脉分受标签等级/认证加成 */
export function computePersonValue(person: Person, tagMeta?: UserTagMeta | null): PersonValue {
  const meta = tagMeta ?? person.tagMeta ?? null
  let networkQuality = networkQualityFromPerson(person, meta)
  let tagLevel: TagLevel
  let tagScore: number

  if (meta && Object.keys(meta).length > 0) {
    tagScore = computeTagScoreFromMeta(meta)
    tagLevel = aggregateTagLevel(meta) as TagLevel
  } else {
    const legacy = tagLevelFromPerson(person)
    tagLevel = legacy.level
    tagScore = legacy.score
  }

  const totalValue = Math.round(networkQuality * 14 + tagScore * 11 + (hash(person.id + person.name) % 90))

  return {
    networkQuality,
    tagLevel,
    tagLevelName: TAG_LEVEL_NAMES[tagLevel],
    tagScore,
    totalValue,
  }
}

export function withPersonValue(person: Person): Person {
  if (person.value) return person
  return { ...person, value: computePersonValue(person, person.tagMeta) }
}

/** 登录用户：结合名片 tagMeta */
export function computeAccountHolderValue(
  userId: string,
  createdAt: string,
  tagMeta?: UserTagMeta | null,
): PersonValue {
  if (tagMeta && Object.keys(tagMeta).length > 0) {
    const networkQuality = clamp(
      52 + networkBoostFromTagMeta(tagMeta) + (hash(userId) % 12),
      0,
      100,
    )
    const tagLevel = aggregateTagLevel(tagMeta) as TagLevel
    const tagScore = computeTagScoreFromMeta(tagMeta)
    const totalValue = Math.round(networkQuality * 14 + tagScore * 11)
    return {
      networkQuality,
      tagLevel,
      tagLevelName: TAG_LEVEL_NAMES[tagLevel],
      tagScore,
      totalValue,
    }
  }

  const ageDays = Math.max(
    1,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / (86400 * 1000)),
  )
  const networkQuality = clamp(48 + Math.min(ageDays, 60) + (hash(userId) % 18), 0, 100)
  const tagLevel = clamp(1 + Math.floor(ageDays / 45) + (hash(userId) % 2), 1, 4) as TagLevel
  const tagScore = clamp(32 + tagLevel * 16, 0, 100)
  const totalValue = Math.round(networkQuality * 14 + tagScore * 11 + ageDays * 3)

  return {
    networkQuality,
    tagLevel,
    tagLevelName: TAG_LEVEL_NAMES[tagLevel],
    tagScore,
    totalValue,
  }
}