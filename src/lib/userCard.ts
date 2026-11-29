import { MOCK_PEOPLE } from '@/data/people'
import type { Person } from '@/types/person'
import type { UserCard, UserCardView, NetworkLink } from '@/types/userCard'
import type { UserProfile } from '@/types/auth'
import { computePersonValue } from '@/lib/personValue'
import {
  defaultTagGroups,
  flattenTagGroups,
  migrateLegacyFlatTags,
  sanitizeTagGroups,
  TAG_CATEGORIES,
  type UserTagGroups,
} from '@/data/presetTags'
import type { Locale } from '@/i18n'
import { getMessages } from '@/i18n'
import { formatTotalValue } from '@/types/value'
import { fetchUserCardRemote, saveUserCardRemote } from '@/api/profileCard'
import { mongoEnabledClient } from '@/lib/runtimeFlags'

const CARDS_KEY = 'egohex.user.cards'

export const useServerProfile = () =>
  process.env.NEXT_PUBLIC_AUTH_MOCK === 'false' && mongoEnabledClient()


function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function defaultAvatarForUser(userId: string, displayName: string): string {
  const seed = encodeURIComponent(`${userId}-${displayName}`)
  return `https://api.dicebear.com/7.x/notionists/svg?seed=${seed}&backgroundColor=f4f4f5`
}

function loadAllCards(): Record<string, UserCard> {
  try {
    const raw = localStorage.getItem(CARDS_KEY)
    return raw ? (JSON.parse(raw) as Record<string, UserCard>) : {}
  } catch {
    return {}
  }
}

function saveAllCards(map: Record<string, UserCard>) {
  localStorage.setItem(CARDS_KEY, JSON.stringify(map))
}

export function defaultUserCard(user: UserProfile, locale: Locale = 'en'): UserCard {
  const d = getMessages(locale).userCardDefaults
  const now = new Date().toISOString()
  const displayName = user.displayName
  return {
    userId: user.id,
    displayName,
    role: d.role,
    bio: d.bio,
    tagGroups: defaultTagGroups(),
    location: d.location,
    scene: d.scene,
    image: defaultAvatarForUser(user.id, displayName),
    updatedAt: now,
  }
}

type StoredUserCard = UserCard & { tags?: string[] }

function normalizeStoredCard(raw: StoredUserCard, user: UserProfile, locale: Locale): UserCard {
  const defaults = defaultUserCard(user, locale)
  let tagGroups: UserTagGroups
  if (raw.tagGroups) {
    tagGroups = sanitizeTagGroups(raw.tagGroups)
  } else if (raw.tags?.length) {
    tagGroups = migrateLegacyFlatTags(raw.tags)
  } else {
    tagGroups = defaultTagGroups()
  }

  return {
    userId: user.id,
    displayName: user.displayName,
    role: raw.role ?? defaults.role,
    bio: raw.bio ?? defaults.bio,
    tagGroups,
    location: raw.location ?? defaults.location,
    scene: raw.scene ?? defaults.scene,
    image: raw.image ?? defaultAvatarForUser(user.id, user.displayName),
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
  }
}

export async function loadUserCardAsync(user: UserProfile, locale: Locale = 'en'): Promise<UserCard> {
  if (useServerProfile()) {
    try {
      const remote = await fetchUserCardRemote()
      if (remote) {
        return normalizeStoredCard(remote, user, locale)
      }
    } catch {
      /* fall back to local */
    }
  }
  return loadUserCard(user, locale)
}

export function loadUserCard(user: UserProfile, locale: Locale = 'en'): UserCard {
  const map = loadAllCards() as Record<string, StoredUserCard>
  const existing = map[user.id]
  if (!existing) return defaultUserCard(user, locale)
  return normalizeStoredCard(existing, user, locale)
}

export async function saveUserCardAsync(card: UserCard): Promise<UserCard> {
  if (useServerProfile()) {
    return saveUserCardRemote(card)
  }
  return saveUserCard(card)
}

export function saveUserCard(card: UserCard): UserCard {
  const trimmed: UserCard = {
    ...card,
    displayName: card.displayName.trim().slice(0, 24) || card.displayName,
    role: card.role.trim().slice(0, 48),
    bio: card.bio.trim().slice(0, 280),
    location: card.location.trim().slice(0, 32),
    scene: card.scene.trim().slice(0, 80),
    tagGroups: sanitizeTagGroups(card.tagGroups),
    updatedAt: new Date().toISOString(),
  }
  const map = loadAllCards()
  map[trimmed.userId] = trimmed
  saveAllCards(map)
  return trimmed
}

export function userCardToPerson(card: UserCard): Person {
  return {
    id: card.userId,
    name: card.displayName,
    role: card.role,
    bio: card.bio,
    image: card.image,
    location: card.location,
    highlights: flattenTagGroups(card.tagGroups),
    degree: 1,
    source: 'local',
  }
}

export function buildUserCardView(
  user: UserProfile,
  card?: UserCard,
  locale: Locale = 'en',
): UserCardView {
  const base = card ?? loadUserCard(user, locale)
  const person = userCardToPerson(base)
  const value = computePersonValue(withPersonValueFields(person))
  const shareSlug = user.id.replace(/-/g, '').slice(0, 12)

  return {
    ...base,
    phoneMasked: user.phoneMasked,
    createdAt: user.createdAt,
    value,
    shareSlug,
  }
}

function withPersonValueFields(person: Person): Person {
  return { ...person, matchScore: 72 }
}

function formatShareTags(groups: UserTagGroups, locale: Locale): string {
  const m = getMessages(locale)
  const sep = locale === 'zh' ? '：' : ': '
  const lines = TAG_CATEGORIES.map((cat) => {
    const list = groups[cat]
    if (!list.length) return ''
    return `${m.tagCategories[cat]}${sep}${list.join(' · ')}`
  }).filter(Boolean)
  return lines.join('\n')
}

export function buildShareText(view: UserCardView, locale: Locale = 'en'): string {
  const m = getMessages(locale)
  const v = view.value
  const tagLevelName = m.value.tagLevels[v.tagLevel]
  const url = `${typeof window !== 'undefined' ? window.location.origin : 'https://egohex.app'}/u/${view.shareSlug}`
  return [
    m.share.header(view.displayName),
    view.role,
    view.bio,
    formatShareTags(view.tagGroups, locale),
    m.share.scoreLine(formatTotalValue(v.totalValue, locale), v.networkQuality, tagLevelName),
    url,
  ]
    .filter(Boolean)
    .join('\n')
}

export function buildUserNetwork(userId: string, locale: Locale = 'en', limit = 14): NetworkLink[] {
  const relations = getMessages(locale).networkRelations
  const h = hash(userId)
  const picked: NetworkLink[] = []
  for (let i = 0; i < MOCK_PEOPLE.length && picked.length < limit; i++) {
    const idx = (h + i * 7) % MOCK_PEOPLE.length
    const p = MOCK_PEOPLE[idx]!
    if (p.id === userId) continue
    const degree = (hash(userId + p.id) % 5) === 0 ? 2 : 1
    const value = computePersonValue({ ...p, degree })
    picked.push({
      personId: p.id,
      name: p.name,
      role: p.role,
      image: p.image,
      relation: relations[(h + i) % relations.length]!,
      degree,
      valueHint: value.totalValue,
    })
  }
  return picked.sort((a, b) => a.degree - b.degree)
}