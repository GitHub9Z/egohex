import { defaultTagGroups, TAG_CATEGORIES } from '@/data/presetTags'
import type { Locale } from '@/i18n'
import { getMessages } from '@/i18n'
import { formatUserRegion } from '@/lib/userCard'
import { computePersonValue } from '@/lib/personValue'
import { migrateLegacyRegion } from '@/lib/userRegion'
import type { Person } from '@/types/person'
import { formatTotalValue } from '@/types/value'

function formatShareTags(groups: ReturnType<typeof defaultTagGroups>, locale: Locale): string {
  const m = getMessages(locale)
  const sep = locale === 'zh' ? '：' : ': '
  return TAG_CATEGORIES.map((cat) => {
    const list = groups[cat]
    if (!list.length) return ''
    return `${m.tagCategories[cat]}${sep}${list.join(' · ')}`
  })
    .filter(Boolean)
    .join('\n')
}

/** 分享链接直接用完整 id，打开 /u/[id] 个人主页 */
export function personShareSlug(personId: string): string {
  return personId
}

export function shareOrigin(): string {
  return typeof window !== 'undefined' ? window.location.origin : 'https://egohex.com'
}

export function buildPersonShareText(person: Person, locale: Locale = 'zh'): string {
  const m = getMessages(locale)
  const tagGroups = person.tagGroups ?? defaultTagGroups()
  const value = person.value ?? computePersonValue(person)
  const tagLevelName = m.value.tagLevels[value.tagLevel]
  const region = migrateLegacyRegion({
    country: person.country ?? '',
    province: person.province ?? '',
    location: person.regionCity ?? person.location ?? '',
  })
  const regionLine = formatUserRegion(
    { country: region.country, province: region.province, location: region.location },
    m.userCardDefaults.location,
  )
  const url = `${shareOrigin()}/u/${personShareSlug(person.id)}`

  return [
    m.share.header(person.name),
    person.role,
    person.bio,
    formatShareTags(tagGroups, locale),
    regionLine,
    m.share.scoreLine(formatTotalValue(value.totalValue, locale), value.networkQuality, tagLevelName),
    url,
  ]
    .filter(Boolean)
    .join('\n')
}