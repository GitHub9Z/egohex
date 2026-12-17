import type { UserTagGroups } from '@/data/presetTags'
import { flattenTagGroups } from '@/data/presetTags'

export type GuideDraftForBio = {
  displayName: string
  role: string
  helpOffer: string
  tagGroups: UserTagGroups
  country: string
  province: string
  location: string
  scene: string
}

export type SynthesizedProfileLocal = {
  displayName: string
  role: string
  bio: string
  scene: string
}

function clip(text: string, max: number) {
  const t = text.trim()
  return t.length <= max ? t : t.slice(0, max)
}

/** 快速引导：不依赖 LLM，用称呼/角色/标签/城市拼简介 */
export function synthesizeProfileCardLocal(
  draft: GuideDraftForBio,
  locale: 'zh' | 'en',
): SynthesizedProfileLocal {
  const name = draft.displayName.trim()
  const role = draft.role.trim()
  const tags = flattenTagGroups(draft.tagGroups).slice(0, 6)
  const city = draft.location.trim() || draft.province.trim()
  const region =
    locale === 'zh'
      ? [draft.country.trim(), draft.province.trim(), draft.location.trim()].filter(Boolean).join('·') ||
        city
      : [draft.location.trim(), draft.province.trim(), draft.country.trim()].filter(Boolean).join(', ')

  const topic = tags[0] || role || (locale === 'zh' ? '彼此领域' : 'shared interests')
  const scene =
    draft.scene.trim() ||
    (locale === 'zh'
      ? `常在${region || '国内'}，欢迎围绕${topic}交流。`
      : `Based in ${region || 'your region'} — open to chats around ${topic}.`)

  if (locale === 'zh') {
    const tagLine = tags.length ? `标签：${tags.join('、')}。` : ''
    const who = role ? `${name}，${role}。` : `${name}。`
    const bio = `${who}${tagLine}${region ? `坐标 ${region}。` : ''}欢迎同名引荐与合作。`
    return {
      displayName: clip(name, 24),
      role: clip(role, 48),
      bio: clip(bio, 280),
      scene: clip(scene, 80),
    }
  }

  const tagLine = tags.length ? `Tags: ${tags.join(', ')}. ` : ''
  const who = role ? `${name} — ${role}. ` : `${name}. `
  const bio = `${who}${tagLine}${region ? `Based in ${region}. ` : ''}Open to intros.`
  return {
    displayName: clip(name, 24),
    role: clip(role, 48),
    bio: clip(bio, 280),
    scene: clip(scene, 80),
  }
}