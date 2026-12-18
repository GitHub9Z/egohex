import { formatUserRegion, migrateLegacyRegion } from '@/lib/userRegion'

export type CardIndustryFields = {
  displayName?: string
  bio?: string
  country?: string
  province?: string
  location?: string
}

/** 行业分类用的资料文本。展示名不参与：改名不应触发重判行业 */
export function cardIndustryText(card: CardIndustryFields): {
  bio: string
  location: string
} {
  const region = migrateLegacyRegion({
    country: card.country ?? '',
    province: card.province ?? '',
    location: card.location ?? '',
  })
  const location = formatUserRegion(region)
  const bio = [card.bio?.trim(), location].filter(Boolean).join(' ')
  return { bio, location }
}

/** 简介/地区指纹：相同则不必再调行业模型；不含 displayName */
export function cardIndustryFingerprint(card: CardIndustryFields): string {
  const { bio, location } = cardIndustryText(card)
  return `${bio}\n${location}`.trim()
}