import type { TagCategory, UserTagGroups } from '@/data/presetTags'
import { defaultTagGroups, flattenTagGroups, sanitizeTagGroups } from '@/data/presetTags'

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

export type GuideStepId = 'identity' | 'tags' | 'region'

export const GUIDE_STEP_ORDER: GuideStepId[] = ['identity', 'tags', 'region']

export const GUIDE_STEP_COUNT = GUIDE_STEP_ORDER.length

export function isTagsStep(step: GuideStepId): step is 'tags' {
  return step === 'tags'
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
    country: '',
    province: '',
    location: '',
    scene: '',
  }
}

export function regionFilled(draft: ProfileGuideDraft): boolean {
  const country = draft.country.trim()
  const province = draft.province.trim()
  const city = draft.location.trim()
  return country.length >= 1 && (province.length >= 1 || city.length >= 1)
}

/** 引导问答是否收齐（bio 由合成步骤生成） */
export function isGuideInputComplete(draft: ProfileGuideDraft): boolean {
  return (
    draft.displayName.trim().length >= 1 &&
    draft.role.trim().length >= 2 &&
    flattenTagGroups(sanitizeTagGroups(draft.tagGroups)).length >= 1 &&
    regionFilled(draft)
  )
}

export function isGuideDraftComplete(draft: ProfileGuideDraft): boolean {
  return isGuideInputComplete(draft) && draft.bio.trim().length >= 8
}

export function tagCategoryForStep(_step: GuideStepId): TagCategory | null {
  return null
}