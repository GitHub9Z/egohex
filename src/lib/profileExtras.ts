import {
  EMPTY_PROFILE_EXTRAS,
  PROFILE_EXTRAS_LIMITS,
  PROFILE_LINK_TYPES,
  PROFILE_STATUSES,
  type ProfileExtras,
  type ProfileLink,
  type ProfileLinkType,
} from '@/types/profileExtras'

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : []
}

/** 外链只接受 http(s)；微信号不是网址，原样保留为文本 */
function cleanLink(raw: unknown): ProfileLink | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const type = (PROFILE_LINK_TYPES as readonly string[]).includes(String(r.type))
    ? (r.type as ProfileLinkType)
    : 'other'
  const value = str(r.value, 200)
  if (!value) return null
  if (type === 'wechat') return { type, value: value.slice(0, 40) }
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`
  try {
    const u = new URL(withScheme)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return { type, value: u.toString() }
  } catch {
    return null
  }
}

/** 名片扩展资料的唯一入口：前端保存前、服务端入库前都走这里 */
export function sanitizeProfileExtras(input: unknown): ProfileExtras {
  if (!input || typeof input !== 'object') return { ...EMPTY_PROFILE_EXTRAS }
  const r = input as Record<string, unknown>
  const L = PROFILE_EXTRAS_LIMITS
  return {
    coverImage: str(r.coverImage, 512),
    offer: str(r.offer, L.text),
    focus: str(r.focus, L.text),
    seeking: str(r.seeking, L.text),
    experiences: arr(r.experiences)
      .map((e) => {
        const x = (e ?? {}) as Record<string, unknown>
        return { company: str(x.company, 40), title: str(x.title, 40), years: str(x.years, 20) }
      })
      .filter((e) => e.company || e.title)
      .slice(0, L.experiences),
    education: arr(r.education)
      .map((e) => {
        const x = (e ?? {}) as Record<string, unknown>
        return { school: str(x.school, 40), major: str(x.major, 40), years: str(x.years, 20) }
      })
      .filter((e) => e.school)
      .slice(0, L.education),
    links: arr(r.links)
      .map(cleanLink)
      .filter((l): l is ProfileLink => l !== null)
      .slice(0, L.links),
    languages: [...new Set(arr(r.languages).map((l) => str(l, 16)).filter(Boolean))].slice(0, L.languages),
    status: (PROFILE_STATUSES as readonly string[]).includes(String(r.status))
      ? (r.status as ProfileExtras['status'])
      : '',
  }
}

export function pickProfileExtras(source: Partial<ProfileExtras> | null | undefined): ProfileExtras {
  return sanitizeProfileExtras(source ?? {})
}

export function hasAnyExtras(e: ProfileExtras): boolean {
  return Boolean(
    e.offer ||
      e.focus ||
      e.seeking ||
      e.experiences.length ||
      e.education.length ||
      e.links.length ||
      e.languages.length,
  )
}
