import { formatUserRegion, migrateLegacyRegion } from '@/lib/userRegion'

export type CardIndustryFields = {
  displayName?: string
  bio?: string
  country?: string
  province?: string
  location?: string
}

/** 行业分类 / 推断用的资料文本：展示名 + 简介 + 地区 */
export function cardIndustryText(card: CardIndustryFields): {
  displayName?: string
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
  return {
    displayName: card.displayName?.trim() || undefined,
    bio,
    location,
  }
}