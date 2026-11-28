import type { Locale } from '@/i18n'

const KEY = 'egohex.locale'

export function readStoredLocale(): Locale | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === 'en' || raw === 'zh') return raw
  } catch {
    /* ignore */
  }
  return null
}

export function writeStoredLocale(locale: Locale) {
  try {
    localStorage.setItem(KEY, locale)
  } catch {
    /* ignore */
  }
}

export const DEFAULT_LOCALE: Locale = 'en'