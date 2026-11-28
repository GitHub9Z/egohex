import { MOCK_PEOPLE } from '@/data/people'
import type { Locale } from '@/i18n'
import { getMessages } from '@/i18n'
import { mockReachForPerson } from '@/lib/mockReach'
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

function assignFilter(personId: string, seed: string): RecommendFilter {
  const roll = hash(personId + seed) % 10
  if (roll < 4) return 'pick'
  if (roll < 7) return 'near'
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
  const reach = mockReachForPerson(person.id, person.name, seed, 3)
  const score = 62 + (hash(person.id + seed) % 28)
  const layer =
    reach.degree === 1 ? m.layerNear : m.layerHops(reach.degree)
  const enriched = {
    ...person,
    degree: reach.degree,
    pathNames: reach.pathNames,
    matchScore: score,
    matchReason: layer,
  }
  return { ...enriched, value: computePersonValue(enriched) }
}

export function buildRecommendations(userSeed = 'guest', locale: Locale = 'en'): RecommendItem[] {
  const ordered = [...MOCK_PEOPLE].sort((a, b) => hash(a.id + userSeed) - hash(b.id + userSeed))

  return ordered.slice(0, 12).map((p) => {
    const filter = assignFilter(p.id, userSeed)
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