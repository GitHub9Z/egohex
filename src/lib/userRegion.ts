import { countryNameToIso } from '@/lib/countryFlag'
import type { Person } from '@/types/person'
import type { UserCard } from '@/types/userCard'

export type RegionParts = {
  country: string
  province: string
  location: string
}

const CN_MUNICIPALITIES = new Set(['上海', '北京', '天津', '重庆', '香港', '澳门'])

const OVERSEAS_CITY_COUNTRY: Record<string, string> = {
  新加坡: '新加坡',
  东京: '日本',
  大阪: '日本',
  首尔: '韩国',
  伦敦: '英国',
  巴黎: '法国',
  柏林: '德国',
  纽约: '美国',
  旧金山: '美国',
  洛杉矶: '美国',
  温哥华: '加拿大',
  悉尼: '澳大利亚',
  墨尔本: '澳大利亚',
}

function isChinesePlaceToken(text: string): boolean {
  return /^[\u4e00-\u9fff]{2,12}$/.test(text)
}

/** 按顺序去重，避免「上海 · 上海 · 上海」 */
export function uniqueRegionTokens(...parts: (string | undefined)[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const p of parts) {
    const t = (p ?? '').trim()
    if (!t || seen.has(t)) continue
    seen.add(t)
    out.push(t)
  }
  return out
}

export function regionPlaceLine(province: string, location: string): string {
  return uniqueRegionTokens(province, location).join(' · ')
}

/** 引导里一条输入：上海 / 中国 上海 / 广东 深圳 */
export function parseRegionFromGuideInput(raw: string): RegionParts {
  const text = raw.trim()
  if (!text) return { country: '', province: '', location: '' }

  const splitters = /[·/,，、\s]+/
  if (splitters.test(text)) {
    const parts = text.split(splitters).map((s) => s.trim()).filter(Boolean)
    if (parts.length >= 3) {
      return normalizeRegion({
        country: parts[0]!,
        province: parts[1]!,
        location: parts.slice(2).join(' '),
      })
    }
    if (parts.length === 2) {
      if (countryNameToIso(parts[0]!)) {
        return normalizeRegion({
          country: parts[0]!,
          province: '',
          location: parts[1]!,
        })
      }
      return normalizeRegion({
        country: '',
        province: parts[0]!,
        location: parts[1]!,
      })
    }
  }

  return normalizeRegion(migrateLegacyRegion({ location: text }))
}

/** 合并重复字段；直辖市误填时补全「中国」 */
export function normalizeRegion(parts: RegionParts): RegionParts {
  let country = parts.country.trim()
  let province = parts.province.trim()
  let location = parts.location.trim()

  const distinct = uniqueRegionTokens(country, province, location)

  if (distinct.length === 1) {
    const only = distinct[0]!
    if (CN_MUNICIPALITIES.has(only)) {
      return { country: '中国', province: only, location: only }
    }
    if (countryNameToIso(only)) {
      return { country: only, province: '', location: '' }
    }
    const overseasCountry = OVERSEAS_CITY_COUNTRY[only]
    if (overseasCountry) {
      return { country: overseasCountry, province: '', location: only }
    }
    if (isChinesePlaceToken(only)) {
      return { country: '中国', province: '', location: only }
    }
    return { country: '', province: '', location: only }
  }

  if (country && country === province && country === location) {
    if (CN_MUNICIPALITIES.has(country)) {
      return { country: '中国', province: country, location: country }
    }
    return { country, province: '', location: country }
  }

  if (country === '中国' && province && province === location) {
    return { country, province, location }
  }

  if (CN_MUNICIPALITIES.has(location) && !country) {
    country = '中国'
    if (!province) province = location
  }

  if (CN_MUNICIPALITIES.has(country) && countryNameToIso('中国')) {
    const city = country
    country = '中国'
    if (!province) province = city
    if (!location) location = city
  }

  if (
    !country &&
    (province || location) &&
    (isChinesePlaceToken(province) || isChinesePlaceToken(location))
  ) {
    country = '中国'
  }

  return { country, province, location }
}

export function regionFilled(parts: RegionParts): boolean {
  const country = parts.country.trim()
  const province = parts.province.trim()
  const city = parts.location.trim()
  if (!country && !province && !city) return false
  if (city && (country || province)) return true
  if (country && (province || city)) return true
  if (country && countryNameToIso(country)) return true
  return false
}

/** 旧数据：国家/省写在 location 一列里 */
export function migrateLegacyRegion(raw: {
  country?: string
  province?: string
  location?: string
}): RegionParts {
  let country = (raw.country ?? '').trim()
  let province = (raw.province ?? '').trim()
  let city = (raw.location ?? '').trim()

  if (country) return { country, province, location: city }

  if (city.includes('·')) {
    const parts = city.split('·').map((s) => s.trim()).filter(Boolean)
    if (parts.length >= 3) {
      return {
        country: parts[0]!,
        province: parts[1]!,
        location: parts.slice(2).join(' · '),
      }
    }
    if (parts.length === 2) {
      if (countryNameToIso(parts[0]!)) {
        return { country: parts[0]!, province: '', location: parts[1]! }
      }
      return { country: '', province: parts[0]!, location: parts[1]! }
    }
  }

  return { country, province, location: city }
}

export function regionFromUserCard(card: Pick<UserCard, 'country' | 'province' | 'location'>): RegionParts {
  return normalizeRegion(migrateLegacyRegion(card))
}

export function formatUserRegion(
  card: Pick<UserCard, 'country' | 'province' | 'location'>,
  emptyLabel = '—',
): string {
  const normalized = regionFromUserCard(card)
  const parts = uniqueRegionTokens(normalized.country, normalized.province, normalized.location)
  return parts.length ? parts.join(' · ') : emptyLabel
}

/** 简介里提到的城市 → 示意地域（仅示意人脉 fallback） */
const BIO_CITY_REGION: { token: string; region: RegionParts }[] = [
  { token: '上海', region: { country: '中国', province: '上海', location: '上海' } },
  { token: '北京', region: { country: '中国', province: '北京', location: '北京' } },
  { token: '深圳', region: { country: '中国', province: '广东', location: '深圳' } },
  { token: '杭州', region: { country: '中国', province: '浙江', location: '杭州' } },
  { token: '成都', region: { country: '中国', province: '四川', location: '成都' } },
  { token: '广州', region: { country: '中国', province: '广东', location: '广州' } },
  { token: '长三角', region: { country: '中国', province: '江浙沪', location: '长三角' } },
  { token: '新加坡', region: { country: '新加坡', province: '', location: '新加坡' } },
  { token: '纽约', region: { country: '美国', province: '纽约州', location: '纽约' } },
  { token: '伦敦', region: { country: '英国', province: '', location: '伦敦' } },
  { token: '东京', region: { country: '日本', province: '', location: '东京' } },
]

function regionFromBio(person: Person): RegionParts | null {
  const hay = `${person.bio} ${person.role}`
  for (const { token, region } of BIO_CITY_REGION) {
    if (hay.includes(token)) return region
  }
  return null
}

export function regionFromPerson(person: Person): RegionParts {
  const direct = normalizeRegion(
    migrateLegacyRegion({
      country: person.country,
      province: person.province,
      location: person.regionCity,
    }),
  )
  if (direct.country || direct.province || direct.location) return direct
  if (person.location?.trim()) {
    return migrateLegacyRegion({ location: person.location })
  }
  const fromBio = regionFromBio(person)
  if (fromBio) return fromBio
  return { country: '', province: '', location: '' }
}