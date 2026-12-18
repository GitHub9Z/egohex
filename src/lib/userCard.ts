import { defaultAvatar } from './defaultAvatar'
import type { Person } from '@/types/person'
import type { UserCard, UserCardView, NetworkLink } from '@/types/userCard'
import type { UserProfile } from '@/types/auth'
import { EMPTY_PROFILE_EXTRAS, type ProfileExtras } from '@/types/profileExtras'
import { pickProfileExtras, sanitizeProfileExtras } from '@/lib/profileExtras'
import { bioFirstLine } from '@/lib/bioDisplay'
import { shareOrigin } from '@/lib/personShare'
import { computeAccountHolderValue, computePersonValue } from '@/lib/personValue'
import type { Locale } from '@/i18n'
import { getMessages } from '@/i18n'
import { formatUserRegion, migrateLegacyRegion, normalizeRegion } from '@/lib/userRegion'
import { fetchUserCardRemote, saveUserCardRemote } from '@/api/profileCard'
import { mongoEnabledClient } from '@/lib/runtimeFlags'

export { formatUserRegion }

const CARDS_KEY = 'egohex.user.cards'

export const isServerProfileEnabled = () => mongoEnabledClient()

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function defaultAvatarForUser(userId: string, displayName: string): string {
  const seed = encodeURIComponent(`${userId}-${displayName}`)
  return defaultAvatar(seed)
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
    bio: d.bio,
    country: '',
    province: '',
    location: '',
    image: defaultAvatarForUser(user.id, displayName),
    extras: { ...EMPTY_PROFILE_EXTRAS },
    updatedAt: now,
  }
}

type StoredUserCard = Partial<Omit<UserCard, 'extras'>> & Partial<ProfileExtras> & {
  extras?: Partial<ProfileExtras>
}

function normalizeStoredCard(raw: StoredUserCard, user: UserProfile, locale: Locale): UserCard {
  const defaults = defaultUserCard(user, locale)
  const region = normalizeRegion(
    migrateLegacyRegion({
      country: raw.country ?? defaults.country,
      province: raw.province ?? defaults.province,
      location: raw.location ?? defaults.location,
    }),
  )

  return {
    userId: user.id,
    displayName: raw.displayName ?? user.displayName,
    bio: raw.bio ?? defaults.bio,
    country: region.country,
    province: region.province,
    location: region.location,
    image: raw.image ?? defaultAvatarForUser(user.id, user.displayName),
    isPublicAccount: Boolean(raw.isPublicAccount),
    publicAccountEnabledAt: raw.publicAccountEnabledAt,
    extras: sanitizeProfileExtras({ ...pickProfileExtras(raw), ...(raw.extras ?? {}) }),
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
  }
}

export async function loadUserCardAsync(user: UserProfile, locale: Locale = 'en'): Promise<UserCard> {
  if (isServerProfileEnabled()) {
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
  if (isServerProfileEnabled()) {
    return saveUserCardRemote(card)
  }
  return saveUserCard(card)
}

export function saveUserCard(card: UserCard): UserCard {
  const region = normalizeRegion({
    country: card.country,
    province: card.province,
    location: card.location,
  })
  const trimmed: UserCard = {
    ...card,
    displayName: card.displayName.trim().slice(0, 24) || card.displayName,
    bio: card.bio.trim().slice(0, 3000),
    country: region.country.slice(0, 32),
    province: region.province.slice(0, 32),
    location: region.location.slice(0, 32),
    extras: sanitizeProfileExtras(card.extras),
    updatedAt: new Date().toISOString(),
  }
  const map = loadAllCards()
  map[trimmed.userId] = trimmed
  saveAllCards(map)
  return trimmed
}

export function userCardToPerson(card: UserCard): Person {
  const region = normalizeRegion({
    country: card.country,
    province: card.province,
    location: card.location,
  })
  return {
    id: card.userId,
    name: card.displayName,
    bio: card.bio,
    image: card.image,
    location: formatUserRegion(card),
    country: region.country,
    province: region.province,
    regionCity: region.location,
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
  const value = computeAccountHolderValue(user.id, user.createdAt, base.bio)
  const shareSlug = user.id

  return {
    ...base,
    phoneMasked: user.phoneMasked,
    createdAt: user.createdAt,
    value,
    shareSlug,
  }
}

export function buildShareText(view: UserCardView, locale: Locale = 'en'): string {
  const m = getMessages(locale)
  const v = view.value
  const tagLevelName = m.value.tagLevels[v.tagLevel]
  const url = `${shareOrigin()}/u/${view.shareSlug}`
  return [
    m.share.header(view.displayName),
    view.bio,
    formatUserRegion(view, m.userCardDefaults.location),
    m.share.scoreLine(v.networkQuality, tagLevelName),
    url,
  ]
    .filter(Boolean)
    .join('\n')
}

/** 将真实人脉 Person 转为资料中心「我的人脉」列表 */
export function peopleToNetworkLinks(
  people: Person[],
  locale: Locale = 'en',
  limit = 48,
): NetworkLink[] {
  const relations = getMessages(locale).networkRelations
  return people.slice(0, limit).map((p) => {
    const degree = (p.degree === 2 ? 2 : 1) as 1 | 2
    const value = computePersonValue({ ...p, degree })
    return {
      personId: p.id,
      name: p.name,
      subtitle: bioFirstLine(p.bio),
      image: p.image,
      relation: relations[hash(p.id) % relations.length]!,
      degree,
      valueHint: value.totalValue,
    }
  })
}