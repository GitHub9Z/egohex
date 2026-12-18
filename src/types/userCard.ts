import type { PersonValue } from './value'
import type { ProfileExtras } from './profileExtras'

/** 登录用户的可编辑名片（每人一张） */
export type UserCard = {
  userId: string
  displayName: string
  bio: string
  country: string
  province: string
  /** 城市 */
  location: string
  image: string
  /** 公开账户：全网可搜 */
  isPublicAccount?: boolean
  publicAccountEnabledAt?: string
  extras: ProfileExtras
  updatedAt: string
}

export type UserCardView = UserCard & {
  phoneMasked: string
  createdAt: string
  value: PersonValue
  shareSlug: string
}

export type NetworkLink = {
  personId: string
  name: string
  subtitle: string
  image: string
  relation: string
  degree: 1 | 2
  valueHint?: number
}