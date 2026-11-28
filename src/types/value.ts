/** 人脉质量 + 个人标签等级 → 综合总价值（演示模型） */

export type TagLevel = 1 | 2 | 3 | 4

export type PersonValue = {
  /** 人脉可触达与关系密度，0–100 */
  networkQuality: number
  tagLevel: TagLevel
  tagLevelName: string
  /** 标签维度得分，0–100 */
  tagScore: number
  /** 综合总价值（派生分） */
  totalValue: number
}

import type { Locale } from '@/i18n'

export function formatTotalValue(n: number, locale: Locale = 'en'): string {
  if (n >= 10_000) {
    return locale === 'zh'
      ? `${(n / 10_000).toFixed(1)}万`
      : `${(n / 1000).toFixed(1)}k`
  }
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(Math.round(n))
}