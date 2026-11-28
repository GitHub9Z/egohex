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
  TAG_CATEGORY_LABELS,
  type UserTagGroups,
} from '@/data/presetTags'
import { formatTotalValue } from '@/types/value'

const CARDS_KEY = 'egohex.user.cards'

const RELATION_LABELS = ['同事', '校友', '共创', '引荐人', '活动相识', '投资圈', '社群']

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

export function defaultUserCard(user: UserProfile): UserCard {
  const now = new Date().toISOString()
  const displayName = user.displayName
  return {
    userId: user.id,
    displayName,
    role: '探索者与连接者',
    bio: '在 EgoHex 上完善你的名片，让别人用一句话就能找到你。',
    tagGroups: defaultTagGroups(),
    location: '未填写',
    scene: '适合：轻量交流、共创探路',
    image: defaultAvatarForUser(user.id, displayName),
    updatedAt: now,
  }
}

type StoredUserCard = UserCard & { tags?: string[] }

function normalizeStoredCard(raw: StoredUserCard, user: UserProfile): UserCard {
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
    role: raw.role ?? defaultUserCard(user).role,
    bio: raw.bio ?? defaultUserCard(user).bio,
    tagGroups,
    location: raw.location ?? defaultUserCard(user).location,
    scene: raw.scene ?? defaultUserCard(user).scene,
    image: raw.image ?? defaultAvatarForUser(user.id, user.displayName),
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
  }
}

export function loadUserCard(user: UserProfile): UserCard {
  const map = loadAllCards() as Record<string, StoredUserCard>
  const existing = map[user.id]
  if (!existing) return defaultUserCard(user)
  return normalizeStoredCard(existing, user)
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

export function buildUserCardView(user: UserProfile, card?: UserCard): UserCardView {
  const base = card ?? loadUserCard(user)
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

function formatShareTags(groups: UserTagGroups): string {
  const lines = TAG_CATEGORIES.map((cat) => {
    const list = groups[cat]
    if (!list.length) return ''
    return `${TAG_CATEGORY_LABELS[cat]}：${list.join(' · ')}`
  }).filter(Boolean)
  return lines.join('\n')
}

export function buildShareText(view: UserCardView): string {
  const v = view.value
  const url = `${typeof window !== 'undefined' ? window.location.origin : 'https://egohex.app'}/u/${view.shareSlug}`
  return [
    `【EgoHex 名片】${view.displayName}`,
    view.role,
    view.bio,
    formatShareTags(view.tagGroups),
    `总分 ${formatTotalValue(v.totalValue)} · 人脉 ${v.networkQuality} · 标签 ${v.tagLevelName}`,
    url,
  ]
    .filter(Boolean)
    .join('\n')
}

export function buildUserNetwork(userId: string, limit = 14): NetworkLink[] {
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
      relation: RELATION_LABELS[(h + i) % RELATION_LABELS.length]!,
      degree,
      valueHint: value.totalValue,
    })
  }
  return picked.sort((a, b) => a.degree - b.degree)
}