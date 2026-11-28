import { MOCK_PEOPLE } from '@/data/people'
import { mockReachForPerson } from '@/lib/mockReach'
import { computePersonValue } from '@/lib/personValue'
import type { Person } from '@/types/person'
import type { RecommendFilter, RecommendItem } from '@/types/recommend'

const FILTERS: { id: RecommendFilter; label: string }[] = [
  { id: 'pick', label: '精选' },
  { id: 'near', label: '更近' },
  { id: 'resonance', label: '同频' },
]

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

const RESONANCE_SNIPPETS = [
  '和你常搜的话题相似',
  '朋友提起过 TA',
  '最近在图谱里很活跃',
  '适合随便打个招呼',
  '也许能聊上半小时',
]

const NEAR_SNIPPETS = [
  '1～2 层内可达',
  '经一位朋友可引荐',
  '不必绕太远的关系',
]

function enrichPerson(person: Person, seed: string): Person {
  const reach = mockReachForPerson(person.id, person.name, seed, 3)
  const score = 62 + (hash(person.id + seed) % 28)
  const layer = reach.degree === 1 ? '近在旁边' : `${reach.degree} 层内可触达`
  const enriched = {
    ...person,
    degree: reach.degree,
    pathNames: reach.pathNames,
    matchScore: score,
    matchReason: layer,
  }
  return { ...enriched, value: computePersonValue(enriched) }
}

function assignFilter(personId: string, seed: string): RecommendFilter {
  const roll = hash(personId + seed) % 10
  if (roll < 4) return 'pick'
  if (roll < 7) return 'near'
  return 'resonance'
}

function reasonFor(filter: RecommendFilter, personId: string, seed: string): string {
  const h = hash(personId + filter + seed)
  if (filter === 'near') return NEAR_SNIPPETS[h % NEAR_SNIPPETS.length]
  if (filter === 'resonance') return RESONANCE_SNIPPETS[h % RESONANCE_SNIPPETS.length]
  const mix = [
    `${(h % 3) + 2} 位你们都认识`,
    '像会在同一场合出现的人',
    '值得一问，不必很正式',
    '从闲聊开始就好',
  ]
  return mix[h % mix.length]
}

export const RECOMMEND_FILTERS = FILTERS

export function buildRecommendations(userSeed = 'guest'): RecommendItem[] {
  const ordered = [...MOCK_PEOPLE].sort((a, b) => hash(a.id + userSeed) - hash(b.id + userSeed))

  return ordered.slice(0, 12).map((p) => {
    const filter = assignFilter(p.id, userSeed)
    const person = enrichPerson(p, `rec-${userSeed}`)
    return {
      person,
      filter,
      reason: reasonFor(filter, p.id, userSeed),
    }
  })
}

export function filterRecommendations(
  items: RecommendItem[],
  filter: RecommendFilter,
): RecommendItem[] {
  if (filter === 'pick') {
    return [...items]
      .sort((a, b) => (b.person.matchScore ?? 0) - (a.person.matchScore ?? 0))
      .slice(0, 6)
  }
  return items.filter((i) => i.filter === filter).slice(0, 6)
}