import type { TagCategory, UserTagGroups } from '@/data/presetTags'
import { defaultTagGroups } from '@/data/presetTags'
import { regionFilled as regionPartsFilled } from '@/lib/userRegion'

export type ProfileGuideDraft = {
  displayName: string
  role: string
  bio: string
  /** 一步自述（合成简介用） */
  helpOffer: string
  currentFocus: string
  meetIntent: string
  hangout: string
  tagGroups: UserTagGroups
  country: string
  province: string
  location: string
  scene: string
}

export type GuideStepId = 'identity' | 'region'

export const GUIDE_STEP_ORDER: GuideStepId[] = ['identity', 'region']

export const GUIDE_STEP_COUNT = GUIDE_STEP_ORDER.length

export function isTagsStep(_step: GuideStepId): false {
  return false
}

export function emptyGuideDraft(): ProfileGuideDraft {
  return {
    displayName: '',
    role: '',
    bio: '',
    helpOffer: '',
    currentFocus: '',
    meetIntent: '',
    hangout: '',
    tagGroups: defaultTagGroups(),
    country: '中国',
    province: '',
    location: '',
    scene: '',
  }
}

/** 邀请流程预填的示例简介（角色字段已废弃，不再收集） */
export function inviteExampleProfile(locale: 'zh' | 'en'): Pick<ProfileGuideDraft, 'bio'> {
  if (locale === 'en') {
    return {
      bio: 'I build web products and care about craft and velocity. Happy to swap notes with peers in the same field.',
    }
  }
  return {
    bio: '我在互联网做前端开发，关注工程效率与体验细节。欢迎同行聊聊协作和踩坑经验。',
  }
}

export function regionFilled(draft: ProfileGuideDraft): boolean {
  return regionPartsFilled({
    country: draft.country,
    province: draft.province,
    location: draft.location,
  })
}

/** 引导问答是否收齐（邀请须含简介，便于识别行业；角色字段已废弃） */
export function isGuideInputComplete(
  draft: ProfileGuideDraft,
  variant: 'invite' | 'onboarding' = 'onboarding',
): boolean {
  if (draft.displayName.trim().length < 1 || !regionFilled(draft)) return false
  if (variant === 'invite') {
    return draft.bio.trim().length >= 8
  }
  return true
}

export function isGuideDraftComplete(
  draft: ProfileGuideDraft,
  variant: 'invite' | 'onboarding' = 'onboarding',
): boolean {
  return isGuideInputComplete(draft, variant) && draft.bio.trim().length >= 8
}

export function tagCategoryForStep(_step: GuideStepId): TagCategory | null {
  return null
}
