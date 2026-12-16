import type { AppMessages, Locale } from '@/i18n'
import type { ClientNotification } from '@/types/notification'
import type { ServiceInfo } from '@/types/post'

export function formatRelative(iso: string, locale: Locale, m: AppMessages): string {
  const t = m.social.time
  const diff = Math.max(0, (Date.now() - Date.parse(iso)) / 1000)
  if (diff < 60) return t.justNow
  if (diff < 3600) return t.minutesAgo(Math.floor(diff / 60))
  if (diff < 86400) return t.hoursAgo(Math.floor(diff / 3600))
  if (diff < 7 * 86400) return t.daysAgo(Math.floor(diff / 86400))
  return new Date(iso).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatNumber(n: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US').format(n)
}

/** 计数类展示：1.2万 / 12.3K */
export function formatCount(n: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

export function formatNotification(n: ClientNotification, locale: Locale, m: AppMessages): string {
  const extra = n.type === 'unlock' || n.type === 'income'
    ? n.amount ? formatNumber(n.amount, locale) : ''
    : n.text
  const labels = m.social.notifications
  return labels.text[n.type]?.(n.actor?.name ?? '', extra) || n.text || labels.title
}

export function formatServicePrice(s: ServiceInfo, locale: Locale, m: AppMessages): string {
  if (s.priceMin == null && s.priceMax == null) return m.social.post.priceNegotiable
  const min = s.priceMin != null ? formatNumber(s.priceMin, locale) : ''
  const max = s.priceMax != null ? formatNumber(s.priceMax, locale) : ''
  return m.social.post.price(min || max, min ? max : '', s.unit ?? '')
}

export function formatDate(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'short',
  })
}
