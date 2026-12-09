import type { Locale } from '@/i18n'
import { getMessages } from '@/i18n'
import { computePersonValue } from '@/lib/personValue'
import type { Person } from '@/types/person'
import type { RecommendFilter, RecommendItem } from '@/types/recommend'

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function getRecommendFilters(locale: Locale) {
  const m = getMessages(locale)
  return [
    { id: 'pick' as const, label: m.recommend.filters.pick },
    { id: 'near' as const, label: m.recommend.filters.near },
    { id: 'resonance' as const, label: m.recommend.filters.resonance },
  ]
}

function assignFilter(person: Person, seed: string): RecommendFilter {
  if (person.degree === 1 || person.canDm) return 'near'
  if (person.degree === 2 || person.visibility === 'public') return 'resonance'
  const roll = hash(person.id + seed) % 10
  if (roll < 6) return 'pick'
  return 'resonance'
}

function reasonFor(
  filter: RecommendFilter,
  personId: string,
  seed: string,
  locale: Locale,
): string {
  const sn = getMessages(locale).recommend.snippets
  const h = hash(personId + filter + seed)
  if (filter === 'near') return sn.near[h % sn.near.length]!
  if (filter === 'resonance') return sn.resonance[h % sn.resonance.length]!
  const pick = sn.pick[h % sn.pick.length]!
  return typeof pick === 'function' ? pick((h % 3) + 2) : pick
}

function enrichPerson(person: Person, seed: string, locale: Locale): Person {
  const m = getMessages(locale).recommend.snippets
  const degree = (person.degree ?? 1) as 1 | 2 | 3
  const pathNames = person.pathNames?.length
    ? person.pathNames
    : degree === 1
      ? ['你', person.name]
      : ['你', '…', person.name]
  const score = person.matchScore ?? 62 + (hash(person.id + seed) % 28)
  const layer = degree === 1 ? m.layerDirect : m.layerHops(degree)
  const enriched = {
    ...person,
    degree,
    pathNames,
    matchScore: score,
    matchReason:
      person.matchReason ?? (degree === 1 ? undefined : layer),
  }
  return { ...enriched, value: computePersonValue(enriched) }
}

/** 基于真实人脉池生成推荐；无人脉时返回空列表 */
export function buildRecommendations(
  people: Person[],
  userSeed = 'guest',
  locale: Locale = 'en',
): RecommendItem[] {
  const visiblePeople = people.filter((p) => !p.isAiPersona)
  if (!visiblePeople.length) return []
  const ordered = [...visiblePeople].sort((a, b) => hash(a.id + userSeed) - hash(b.id + userSeed))

  return ordered.slice(0, 12).map((p) => {
    const filter = assignFilter(p, userSeed)
    const person = enrichPerson(p, `rec-${userSeed}`, locale)
    return {
      person,
      filter,
      reason: reasonFor(filter, p.id, userSeed, locale),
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
