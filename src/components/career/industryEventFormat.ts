import { eventImpactForViewer } from '@/data/industryTaxonomy'
import type { IndustryEvent } from '@/types/events'

export const EVENT_TYPE_LABEL: Record<string, string> = {
  policy: '政策', technology: '技术', product: '产品', capital: '资本',
  organization: '组织', regulation: '监管', market: '市场', other: '事件',
}

export function eventDateParts(event: Pick<IndustryEvent, 'eventDate' | 'timePrecision'>): { main: string; sub: string } {
  const [year = '', month = '', day = ''] = event.eventDate.slice(0, 10).split('-')
  switch (event.timePrecision) {
    case 'day': return { main: `${month}.${day}`, sub: year }
    case 'month': return { main: `${Number(month)}月`, sub: year }
    case 'quarter': return { main: `Q${Math.floor((Number(month) - 1) / 3) + 1}`, sub: year }
    case 'year': return { main: year, sub: '全年' }
    default: return { main: `${month}.${day}`, sub: `${year} · 推断` }
  }
}

export type ImpactDirection = 'up' | 'down' | 'flat'

export function impactDirection(months: number): ImpactDirection {
  return months > 0 ? 'up' : months < 0 ? 'down' : 'flat'
}

export function impactArrow(months: number): string {
  return months > 0 ? '▲' : months < 0 ? '▼' : '—'
}

/** 事件对行业寿命的涨跌幅（相对事件发生前），方向由箭头表示，这里只给绝对值 */
export function formatImpactPct(months: number, before: number): string {
  if (!months || before <= 0) return '0.0%'
  const abs = Math.abs((months / before) * 100)
  // ≥0.1% 一位小数；更小的最多两位、最小 0.01%，避免被显示成 0.0%
  if (abs >= 0.1) return `${abs.toFixed(1)}%`
  return `${Math.max(0.01, Number(abs.toFixed(2))).toFixed(2)}%`
}

export function formatImpactMonths(months: number): string {
  const abs = Math.abs(months)
  if (!abs) return '0 个月'
  if (abs < 0.1) {
    const shown = Math.max(0.01, Number(abs.toFixed(2)))
    return `${shown.toFixed(2)} 个月`
  }
  if (Number.isInteger(abs)) return `${abs} 个月`
  return `${abs.toFixed(1)} 个月`
}

/** 事件对当前查看行业的有效寿命冲击（自身绝对月；子孙 = 子行业% × 衰减 × 父基准） */
export function viewerImpactMonths(
  viewerIndustryId: string,
  event: Pick<IndustryEvent, 'industryId' | 'impactMonths'>,
): number {
  return eventImpactForViewer(viewerIndustryId, event.industryId, event.impactMonths)
}

export function eventDateLabel(event: Pick<IndustryEvent, 'eventDate' | 'timePrecision'>): string {
  const [year = '', month = '', day = ''] = event.eventDate.slice(0, 10).split('-')
  switch (event.timePrecision) {
    case 'day': return `${year}年${Number(month)}月${Number(day)}日`
    case 'month': return `${year}年${Number(month)}月`
    case 'quarter': return `${year}年第${Math.floor((Number(month) - 1) / 3) + 1}季度`
    case 'year': return `${year}年`
    default: return `约 ${year}年${Number(month)}月`
  }
}
