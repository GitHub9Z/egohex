export const PROFILE_LINK_TYPES = ['web', 'github', 'linkedin', 'x', 'xiaohongshu', 'wechat', 'other'] as const
export type ProfileLinkType = (typeof PROFILE_LINK_TYPES)[number]

export const PROFILE_STATUSES = ['open', 'taking_work', 'hiring', 'busy'] as const
export type ProfileStatus = (typeof PROFILE_STATUSES)[number]

export type ProfileExperience = { company: string; title: string; years: string }
export type ProfileEducation = { school: string; major: string; years: string }
export type ProfileLink = { type: ProfileLinkType; value: string }

/** 名片扩展资料，全部选填 */
export type ProfileExtras = {
  coverImage: string
  /** 我能提供什么 */
  offer: string
  /** 最近在做什么 */
  focus: string
  /** 想认识什么人 */
  seeking: string
  experiences: ProfileExperience[]
  education: ProfileEducation[]
  links: ProfileLink[]
  languages: string[]
  status: ProfileStatus | ''
}

export const PROFILE_EXTRAS_LIMITS = {
  text: 200,
  experiences: 5,
  education: 3,
  links: 6,
  languages: 6,
} as const

export const EMPTY_PROFILE_EXTRAS: ProfileExtras = {
  coverImage: '',
  offer: '',
  focus: '',
  seeking: '',
  experiences: [],
  education: [],
  links: [],
  languages: [],
  status: '',
}
