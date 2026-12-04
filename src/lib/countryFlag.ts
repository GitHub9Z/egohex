/** 常见国家/地区名称 → ISO 3166-1 alpha-2（用户输入多为中文或英文全称） */
const COUNTRY_ALIASES: Record<string, string> = {
  cn: 'CN',
  china: 'CN',
  prc: 'CN',
  中国: 'CN',
  中国大陆: 'CN',
  中华人民共和国: 'CN',

  us: 'US',
  usa: 'US',
  'united states': 'US',
  america: 'US',
  美国: 'US',
  美利坚: 'US',

  jp: 'JP',
  japan: 'JP',
  日本: 'JP',

  kr: 'KR',
  korea: 'KR',
  'south korea': 'KR',
  韩国: 'KR',
  南韩: 'KR',

  sg: 'SG',
  singapore: 'SG',
  新加坡: 'SG',

  gb: 'GB',
  uk: 'GB',
  'united kingdom': 'GB',
  britain: 'GB',
  england: 'GB',
  英国: 'GB',
  英格兰: 'GB',

  hk: 'HK',
  'hong kong': 'HK',
  香港: 'HK',
  中国香港: 'HK',

  mo: 'MO',
  macau: 'MO',
  macao: 'MO',
  澳门: 'MO',
  中国澳门: 'MO',

  tw: 'TW',
  taiwan: 'TW',
  台湾: 'TW',
  中国台湾: 'TW',

  ca: 'CA',
  canada: 'CA',
  加拿大: 'CA',

  au: 'AU',
  australia: 'AU',
  澳大利亚: 'AU',
  澳洲: 'AU',

  de: 'DE',
  germany: 'DE',
  德国: 'DE',

  fr: 'FR',
  france: 'FR',
  法国: 'FR',

  nl: 'NL',
  netherlands: 'NL',
  荷兰: 'NL',

  ch: 'CH',
  switzerland: 'CH',
  瑞士: 'CH',

  in: 'IN',
  india: 'IN',
  印度: 'IN',

  my: 'MY',
  malaysia: 'MY',
  马来西亚: 'MY',

  th: 'TH',
  thailand: 'TH',
  泰国: 'TH',

  vn: 'VN',
  vietnam: 'VN',
  越南: 'VN',

  id: 'ID',
  indonesia: 'ID',
  印度尼西亚: 'ID',
  印尼: 'ID',

  ph: 'PH',
  philippines: 'PH',
  菲律宾: 'PH',

  ru: 'RU',
  russia: 'RU',
  俄罗斯: 'RU',

  ae: 'AE',
  uae: 'AE',
  'united arab emirates': 'AE',
  阿联酋: 'AE',

  nz: 'NZ',
  'new zealand': 'NZ',
  新西兰: 'NZ',

  it: 'IT',
  italy: 'IT',
  意大利: 'IT',

  es: 'ES',
  spain: 'ES',
  西班牙: 'ES',

  mx: 'MX',
  mexico: 'MX',
  墨西哥: 'MX',

  br: 'BR',
  brazil: 'BR',
  巴西: 'BR',

  ie: 'IE',
  ireland: 'IE',
  爱尔兰: 'IE',

  se: 'SE',
  sweden: 'SE',
  瑞典: 'SE',
}

function normalizeCountryKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function countryNameToIso(country: string): string | null {
  const trimmed = country.trim()
  if (!trimmed) return null
  if (/^[A-Za-z]{2}$/.test(trimmed)) return trimmed.toUpperCase()
  const key = normalizeCountryKey(trimmed)
  if (COUNTRY_ALIASES[key]) return COUNTRY_ALIASES[key]
  for (const [alias, iso] of Object.entries(COUNTRY_ALIASES)) {
    if (key.includes(alias) || alias.includes(key)) return iso
  }
  return null
}

export function isoToFlagEmoji(iso: string): string {
  const code = iso.toUpperCase()
  if (!/^[A-Z]{2}$/.test(code)) return ''
  const base = 0x1f1e6
  return String.fromCodePoint(
    ...[...code].map((ch) => base + (ch.charCodeAt(0) - 65)),
  )
}

export function countryFlagForName(country: string): string {
  const iso = countryNameToIso(country)
  return iso ? isoToFlagEmoji(iso) : ''
}