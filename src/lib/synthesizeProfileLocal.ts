export type GuideDraftForBio = {
  displayName: string
  helpOffer: string
  currentFocus: string
  meetIntent: string
  hangout: string
  country: string
  province: string
  location: string
}

export type SynthesizedProfileLocal = {
  displayName: string
  bio: string
}

function clip(text: string, max: number) {
  const t = text.trim()
  return t.length <= max ? t : t.slice(0, max)
}

/** 快速引导：不依赖 LLM，用称呼与自述拼简介 */
export function synthesizeProfileCardLocal(
  draft: GuideDraftForBio,
  locale: 'zh' | 'en',
): SynthesizedProfileLocal {
  const name = draft.displayName.trim()
  const city = draft.location.trim() || draft.province.trim()
  const region =
    locale === 'zh'
      ? [draft.country.trim(), draft.province.trim(), draft.location.trim()].filter(Boolean).join('·') ||
        city
      : [draft.location.trim(), draft.province.trim(), draft.country.trim()].filter(Boolean).join(', ')

  if (locale === 'zh') {
    const story = draft.helpOffer.trim()
    const splitStory =
      story && !draft.currentFocus.trim() && !draft.meetIntent.trim() && !draft.hangout.trim()
    const bits = splitStory
      ? []
      : [
          draft.helpOffer.trim() ? `擅长帮人：${draft.helpOffer.trim()}` : '',
          draft.currentFocus.trim() ? `最近在忙：${draft.currentFocus.trim()}` : '',
          draft.meetIntent.trim() ? `想认识：${draft.meetIntent.trim()}` : '',
          draft.hangout.trim() ? `常出没：${draft.hangout.trim()}` : '',
        ].filter(Boolean)
    const bio =
      (splitStory ? `${name}。${story}` : bits.join('。')) ||
      `${name}。${draft.currentFocus.trim() || draft.helpOffer.trim()}`
    const withRegion = `${bio}${region ? `。坐标 ${region}。` : ''}`
    return {
      displayName: clip(name, 24),
      bio: clip(withRegion, 280),
    }
  }

  const storyEn = draft.helpOffer.trim()
  const splitStoryEn =
    storyEn && !draft.currentFocus.trim() && !draft.meetIntent.trim() && !draft.hangout.trim()
  const bits = splitStoryEn
    ? []
    : [
        draft.helpOffer.trim() ? `I help with: ${draft.helpOffer.trim()}` : '',
        draft.currentFocus.trim() ? `Focused on: ${draft.currentFocus.trim()}` : '',
        draft.meetIntent.trim() ? `Looking to meet: ${draft.meetIntent.trim()}` : '',
        draft.hangout.trim() ? `Often around: ${draft.hangout.trim()}` : '',
      ].filter(Boolean)
  const bio =
    (splitStoryEn ? `${name}. ${storyEn}` : bits.join('. ')) ||
    `${name}. ${draft.currentFocus.trim() || draft.helpOffer.trim()}`
  const withRegion = `${bio}${region ? `. Based in ${region}.` : ''}`
  return {
    displayName: clip(name, 24),
    bio: clip(withRegion, 280),
  }
}