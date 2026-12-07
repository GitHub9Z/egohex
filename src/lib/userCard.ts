import type { Person } from '@/types/person'
import type { UserCard, UserCardView, NetworkLink } from '@/types/userCard'
import type { UserProfile } from '@/types/auth'
import { EMPTY_PROFILE_EXTRAS, type ProfileExtras } from '@/types/profileExtras'
import { pickProfileExtras, sanitizeProfileExtras } from '@/lib/profileExtras'
import { shareOrigin } from '@/lib/personShare'
import { computePersonValue } from '@/lib/personValue'
import {
  defaultTagGroups,
  flattenTagGroups,
  migrateLegacyFlatTags,
  sanitizeTagGroups,
  TAG_CATEGORIES,
  type UserTagGroups,
} from '@/data/presetTags'
import { syncTagMeta } from '@/lib/tagMeta'
import type { Locale } from '@/i18n'
import { getMessages } from '@/i18n'
import { formatTotalValue } from '@/types/value'
import { migrateLegacyRegion, normalizeRegion, uniqueRegionTokens } from '@/lib/userRegion'
import {
  resolveValuePanelStyle,
  VALUE_PANEL_STYLES,
  type ValuePanelStyle,
} from '@/types/valuePanelStyle'
import { fetchUserCardRemote, saveUserCardRemote } from '@/api/profileCard'
import { mongoEnabledClient } from '@/lib/runtimeFlags'

const CARDS_KEY = 'egohex.user.cards'

export const isServerProfileEnabled = () => mongoEnabledClient()


function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function defaultValuePanelStyleForUser(userId: string): ValuePanelStyle {
  return VALUE_PANEL_STYLES[hash(userId) % VALUE_PANEL_STYLES.length]!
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

export function formatUserRegion(
  card: Pick<UserCard, 'country' | 'province' | 'location'>,
  emptyLabel = '—',
): string {
  const normalized = normalizeRegion(migrateLegacyRegion(card))
  const parts = uniqueRegionTokens(normalized.country, normalized.province, normalized.location)
  return parts.length ? parts.join(' · ') : emptyLabel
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
    tagMeta: syncTagMeta(defaultTagGroups()),
    country: '',
    province: '',
    location: '',
    scene: d.scene,
    image: defaultAvatarForUser(user.id, displayName),
    valuePanelStyle: defaultValuePanelStyleForUser(user.id),
    extras: { ...EMPTY_PROFILE_EXTRAS },
    updatedAt: now,
  }
}

type StoredUserCard = Partial<Omit<UserCard, 'extras'>> & Partial<ProfileExtras> & {
  tags?: string[]
  extras?: Partial<ProfileExtras>
}

function normalizeStoredCard(raw: StoredUserCard, user: UserProfile, locale: Locale): UserCard {
  const defaults = defaultUserCard(user, locale)
  let tagGroups: UserTagGroups
  if (raw.tagGroups) {
    tagGroups = sanitizeTagGroups(raw.tagGroups, { allowCustom: true })
  } else if (raw.tags?.length) {
    tagGroups = migrateLegacyFlatTags(raw.tags)
  } else {
    tagGroups = defaultTagGroups()
  }

  const region = normalizeRegion(
    migrateLegacyRegion({
      country: raw.country ?? defaults.country,
      province: raw.province ?? defaults.province,
      location: raw.location ?? defaults.location,
    }),
  )
  const tagMeta = syncTagMeta(tagGroups, raw.tagMeta ?? defaults.tagMeta)

  return {
    userId: user.id,
    displayName: user.displayName,
    role: raw.role ?? defaults.role,
    bio: raw.bio ?? defaults.bio,
    tagGroups,
    tagMeta,
    country: region.country,
    province: region.province,
    location: region.location,
    scene: raw.scene ?? defaults.scene,
    image: raw.image ?? defaultAvatarForUser(user.id, user.displayName),
    valuePanelStyle: resolveValuePanelStyle(raw.valuePanelStyle ?? defaults.valuePanelStyle),
    isPublicAccount: Boolean(raw.isPublicAccount),
    publicAccountEnabledAt: raw.publicAccountEnabledAt,
    // 服务端把扩展字段平铺在名片上，本地缓存放在 extras 里，两种都认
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
    role: card.role.trim().slice(0, 48),
    bio: card.bio.trim().slice(0, 280),
    country: region.country.slice(0, 32),
    province: region.province.slice(0, 32),
    location: region.location.slice(0, 32),
    scene: card.scene.trim().slice(0, 80),
    tagGroups: sanitizeTagGroups(card.tagGroups, { allowCustom: true }),
    tagMeta: syncTagMeta(sanitizeTagGroups(card.tagGroups, { allowCustom: true }), card.tagMeta),
    extras: sanitizeProfileExtras(card.extras),
    valuePanelStyle: resolveValuePanelStyle(card.valuePanelStyle),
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
    role: card.role,
    bio: card.bio,
    image: card.image,
    location: formatUserRegion(card),
    country: region.country,
    province: region.province,
    regionCity: region.location,
    valuePanelStyle: card.valuePanelStyle,
    highlights: flattenTagGroups(card.tagGroups),
    tagGroups: card.tagGroups,
    tagMeta: card.tagMeta,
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
  const value = computePersonValue(withPersonValueFields(person), base.tagMeta)
  const shareSlug = user.id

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
  const url = `${shareOrigin()}/u/${view.shareSlug}`
  return [
    m.share.header(view.displayName),
    view.role,
    view.bio,
    formatShareTags(view.tagGroups, locale),
    formatUserRegion(view, m.userCardDefaults.location),
    m.share.scoreLine(formatTotalValue(v.totalValue, locale), v.networkQuality, tagLevelName),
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
      role: p.role,
      image: p.image,
      relation: relations[hash(p.id) % relations.length]!,
      degree,
      valueHint: value.totalValue,
    }
  })
}