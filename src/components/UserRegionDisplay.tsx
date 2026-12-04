import { CountryFlag } from '@/components/CountryFlag'
import { normalizeRegion, regionPlaceLine } from '@/lib/userRegion'
import './UserRegionDisplay.css'

type UserRegionDisplayProps = {
  country: string
  province: string
  location: string
  emptyLabel?: string
  className?: string
}

/** 国家用国旗（可识别时），省 · 城市用文字 */
export function UserRegionDisplay({
  country,
  province,
  location,
  emptyLabel = '—',
  className = '',
}: UserRegionDisplayProps) {
  const normalized = normalizeRegion({ country, province, location })
  const countryTrim = normalized.country.trim()
  const place = regionPlaceLine(normalized.province, normalized.location)

  if (!countryTrim && !place) {
    return <span className={`user-region ${className}`.trim()}>{emptyLabel}</span>
  }

  return (
    <span className={`user-region ${className}`.trim()}>
      {countryTrim ? <CountryFlag country={countryTrim} /> : null}
      {place ? <span className="user-region__place">{place}</span> : null}
    </span>
  )
}