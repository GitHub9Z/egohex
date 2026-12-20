/** 后台给用户打的身份标签（VIP / 联合创始人等），可自定义文案与样式 */
export type UserBadge = {
  id: string
  text: string
  /** 文字颜色 */
  color: string
  /** 背景色 */
  background: string
  /** 边框色；缺省用半透明文字色 */
  border?: string
}

export type UserBadgeInput = {
  id?: string
  text: string
  color: string
  background: string
  border?: string
}

export const USER_BADGE_LIMITS = {
  max: 5,
  text: 12,
} as const

const founder = { text: '联合创始人', color: '#ffe7ad', background: '#163e32', border: '#345d4b' }
const legacyFounder = { text: '联合创始人', color: '#5b21b6', background: '#ede9fe', border: '#8b5cf6' }

/** 展示旧预设时直接使用新配色，不改动已存数据或运营手动选择的颜色。 */
export function badgeAppearance<T extends UserBadgeInput>(badge: T): T {
  if (badge.text === legacyFounder.text && badge.color.toLowerCase() === legacyFounder.color &&
    badge.background.toLowerCase() === legacyFounder.background &&
    (!badge.border || badge.border.toLowerCase() === legacyFounder.border)) {
    return { ...badge, ...founder }
  }
  return badge
}

export function isFounderBadge(text: string): boolean {
  return /^(联合创始人|co[ -]?founder)$/i.test(text.trim())
}

/** 管理台快捷预设 */
export const USER_BADGE_PRESETS: Omit<UserBadge, 'id'>[] = [
  { text: 'VIP', color: '#92400e', background: '#fef3c7', border: '#f59e0b' },
  founder,
  { text: '官方', color: '#1d4ed8', background: '#dbeafe', border: '#3b82f6' },
  { text: '早期用户', color: '#065f46', background: '#d1fae5', border: '#10b981' },
  { text: '顾问', color: '#9f1239', background: '#ffe4e6', border: '#fb7185' },
]

const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/

export function normalizeHexColor(raw: unknown, fallback: string): string {
  const value = String(raw ?? '').trim()
  if (!HEX.test(value)) return fallback
  if (value.length === 4) {
    const [, r, g, b] = value
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  return value.toLowerCase()
}

export function cleanUserBadges(raw: unknown): UserBadge[] {
  if (!Array.isArray(raw)) return []
  const out: UserBadge[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const text = String(row.text ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, USER_BADGE_LIMITS.text)
    if (!text) continue
    const id = String(row.id ?? '').trim() || `badge_${out.length + 1}`
    if (seen.has(id)) continue
    seen.add(id)
    const color = normalizeHexColor(row.color, '#1f2937')
    const background = normalizeHexColor(row.background, '#f3f4f6')
    const borderRaw = row.border == null || row.border === '' ? undefined : normalizeHexColor(row.border, color)
    out.push({
      id: id.slice(0, 40),
      text,
      color,
      background,
      ...(borderRaw ? { border: borderRaw } : {}),
    })
    if (out.length >= USER_BADGE_LIMITS.max) break
  }
  return out
}
