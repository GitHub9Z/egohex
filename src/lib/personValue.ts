import { buildPersonDisplay } from './personDisplay'
import type { Person } from '@/types/person'
import type { PersonValue, TagLevel } from '@/types/value'

const TAG_LEVEL_NAMES: Record<TagLevel, string> = {
  1: '初显',
  2: '清晰',
  3: '鲜明',
  4: '枢纽',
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

function networkQualityFromPerson(person: Person): number {
  const degree = person.degree ?? (hash(person.id) % 3) + 1
  const degreeBase = degree === 1 ? 78 : degree === 2 ? 58 : 42
  const matchBoost = (person.matchScore ?? 50) * 0.22
  const jitter = (hash(person.id + 'nq') % 11) - 5
  return clamp(Math.round(degreeBase + matchBoost + jitter), 0, 100)
}

/** 总价值 = 人脉质量 × 权重 + 标签等级 × 权重（演示，非货币） */
export function computePersonValue(person: Person): PersonValue {
  const networkQuality = networkQualityFromPerson(person)
  const { level: tagLevel, score: tagScore } = tagLevelFromPerson(person)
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
  return { ...person, value: computePersonValue(person) }
}

/** 登录用户暂无完整画像时，用账号信息估算 */
export function computeAccountHolderValue(userId: string, createdAt: string): PersonValue {
  const ageDays = Math.max(
    1,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / (86400 * 1000)),
  )
  const networkQuality = clamp(48 + Math.min(ageDays, 60) + (hash(userId) % 18), 0, 100)
  const tagLevel = (clamp(1 + Math.floor(ageDays / 45) + (hash(userId) % 2), 1, 4) as TagLevel)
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