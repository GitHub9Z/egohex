import { EMPTY_PROFILE_EXTRAS, PROFILE_EXTRAS_LIMITS, type ProfileExtras } from '@/types/profileExtras'

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

/** 名片扩展资料的唯一入口：前端保存前、服务端入库前都走这里 */
export function sanitizeProfileExtras(input: unknown): ProfileExtras {
  if (!input || typeof input !== 'object') return { ...EMPTY_PROFILE_EXTRAS }
  const r = input as Record<string, unknown>
  return {
    coverImage: str(r.coverImage, PROFILE_EXTRAS_LIMITS.coverImage),
  }
}

export function pickProfileExtras(source: Partial<ProfileExtras> | Record<string, unknown> | null | undefined): ProfileExtras {
  return sanitizeProfileExtras(source ?? {})
}