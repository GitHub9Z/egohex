/** 名片扩展资料（仅封面） */
export type ProfileExtras = {
  coverImage: string
}

export const PROFILE_EXTRAS_LIMITS = {
  coverImage: 512,
} as const

export const EMPTY_PROFILE_EXTRAS: ProfileExtras = {
  coverImage: '',
}