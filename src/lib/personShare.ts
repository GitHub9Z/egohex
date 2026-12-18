import type { Locale } from '@/i18n'
import { getMessages } from '@/i18n'
import { computePersonValue } from '@/lib/personValue'
import { formatUserRegion, migrateLegacyRegion } from '@/lib/userRegion'
import type { Person } from '@/types/person'

/** 分享链接直接用完整 id，打开 /u/[id] 个人主页 */
export function personShareSlug(personId: string): string {
  return personId
}

export function shareOrigin(): string {
  return typeof window !== 'undefined' ? window.location.origin : 'https://egohex.com'
}

export function buildPersonShareText(person: Person, locale: Locale = 'zh'): string {
  const m = getMessages(locale)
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
    person.bio,
    regionLine,
    m.share.scoreLine(value.networkQuality, tagLevelName),
    url,
  ]
    .filter(Boolean)
    .join('\n')
}