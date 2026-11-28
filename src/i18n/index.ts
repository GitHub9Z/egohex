import { enMessages } from './messages/en'
import { zhMessages } from './messages/zh'
import type { Locale } from './types'

export const messages = {
  en: enMessages,
  zh: zhMessages,
} as const

export type AppMessages = (typeof messages)[Locale]

export function getMessages(locale: Locale): AppMessages {
  return messages[locale]
}

export type { Locale } from './types'
export { LOCALES, LOCALE_LABELS } from './types'