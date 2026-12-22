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
export const USER_BADGE_PRESETS: Omit<UserBadge, 'id'>[] = [
  founder,
  { text: '官方', color: '#e5f6ff', background: '#153d72', border: '#29578c' },
  { text: 'VIP', color: '#ffe4a6', background: '#422b24', border: '#755239' },
  { text: '早期用户', color: '#d8ffed', background: '#10564e', border: '#267069' },
  { text: '顾问', color: '#f2eaff', background: '#413369', border: '#66538b' },
]

const oldPresets = new Map([
  ['联合创始人', [['#5b21b6', '#ede9fe', '#8b5cf6']]],
  ['VIP', [['#92400e', '#fef3c7', '#f59e0b'], ['#825018', '#fff3d8', '#eedbb0']]],
  ['官方', [['#1d4ed8', '#dbeafe', '#3b82f6'], ['#265e9a', '#eaf3ff', '#d2e4f6']]],
  ['早期用户', [['#065f46', '#d1fae5', '#10b981'], ['#20694e', '#e5f4ec', '#cde8da']]],
  ['顾问', [['#9f1239', '#ffe4e6', '#fb7185'], ['#614d8a', '#f1edfa', '#e3daf3']]],
])

/** 只替换完整匹配的旧预设，手动改过的颜色和标签保持原样。 */
export function badgeAppearance<T extends UserBadgeInput>(badge: T): T {
  const old = oldPresets.get(badge.text)
  if (!old?.some(([fg, bg, border]) =>
    badge.color.toLowerCase() === fg && badge.background.toLowerCase() === bg &&
    (!badge.border || badge.border.toLowerCase() === border))) return badge
  return { ...badge, ...USER_BADGE_PRESETS.find(preset => preset.text === badge.text) }
}

export function isFounderBadge(text: string): boolean {
  return /^(联合创始人|co[ -]?founder)$/i.test(text.trim())
}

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
