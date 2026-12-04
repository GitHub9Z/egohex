import { countryFlagForName, countryNameToIso } from '@/lib/countryFlag'
import { getFlagSvgComponent } from '@/lib/flagSvg'
import './CountryFlag.css'

type CountryFlagProps = {
  country: string
  className?: string
}

/** 本地 SVG 国旗（country-flag-icons），不依赖外网 CDN */
export function CountryFlag({ country, className = '' }: CountryFlagProps) {
  const label = country.trim()
  if (!label) return null

  const iso = countryNameToIso(label)
  if (iso) {
    const Svg = getFlagSvgComponent(iso)
    if (Svg) {
      return (
        <span className={`country-flag-wrap ${className}`.trim()} title={label}>
          <Svg className="country-flag country-flag--svg" aria-label={label} role="img" />
        </span>
      )
    }
  }

  const emoji = countryFlagForName(label)
  if (emoji) {
    return (
      <span className={`country-flag country-flag--emoji ${className}`.trim()} title={label} aria-label={label}>
        {emoji}
      </span>
    )
  }

  return <span className={`country-flag country-flag--text ${className}`.trim()}>{label}</span>
}