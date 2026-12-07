import type { UserTagGroups } from '@/data/presetTags'
import type { UserTagMeta } from '@/types/tagMeta'
import type { ValuePanelStyle } from '@/types/valuePanelStyle'
import type { PersonValue } from './value'
import type { ProfileExtras } from './profileExtras'

/** 登录用户的可编辑名片（每人一张） */
export type UserCard = {
  userId: string
  displayName: string
  role: string
  bio: string
  tagGroups: UserTagGroups
  tagMeta: UserTagMeta
  country: string
  province: string
  /** 城市 */
  location: string
  scene: string
  image: string
  /** 总价值卡片背景样式 */
  valuePanelStyle: ValuePanelStyle
  /** 公开账户：全网可搜 */
  isPublicAccount?: boolean
  publicAccountEnabledAt?: string
  /** 封面、我能提供、经历、链接等扩展资料 */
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
  role: string
  image: string
  relation: string
  degree: 1 | 2
  valueHint?: number
}