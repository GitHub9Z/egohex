import { bioFirstLine } from '@/lib/bioDisplay'
import type { Person } from '@/types/person'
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

function bioRichness(bio: string): number {
  const line = bioFirstLine(bio)
  if (line.length > 120) return 3
  if (line.length > 48) return 2
  if (line.length > 12) return 1
  return 0
}

function tagLevelFromPerson(person: Person): { level: TagLevel; score: number } {
  const depth = bioRichness(person.bio)
  let level: TagLevel = 1
  if (depth >= 3) level = 4
  else if (depth >= 2) level = 3
  else if (depth >= 1) level = 2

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

/** 总价值：账号资料丰富度 + 人脉度数 */
export function computePersonValue(person: Person): PersonValue {
  const networkQuality = networkQualityFromPerson(person)
  const legacy = tagLevelFromPerson(person)
  const tagLevel = legacy.level
  const tagScore = legacy.score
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

/** 登录用户：结合账号年龄与简介丰富度 */
export function computeAccountHolderValue(userId: string, createdAt: string, cardBio = ''): PersonValue {
  const ageDays = Math.max(
    1,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / (86400 * 1000)),
  )
  const richness = bioRichness(cardBio)
  const networkQuality = clamp(48 + Math.min(ageDays, 60) + richness * 6 + (hash(userId) % 18), 0, 100)
  const tagLevel = clamp(1 + Math.floor(ageDays / 45) + richness + (hash(userId) % 2), 1, 4) as TagLevel
  const tagScore = clamp(32 + tagLevel * 16 + richness * 8, 0, 100)
  const totalValue = Math.round(networkQuality * 14 + tagScore * 11 + ageDays * 3)

  return {
    networkQuality,
    tagLevel,
    tagLevelName: TAG_LEVEL_NAMES[tagLevel],
    tagScore,
    totalValue,
  }
}