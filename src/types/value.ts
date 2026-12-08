/** 人脉质量 + 个人标签等级 → 综合总价值（演示模型） */

import type { Locale } from '@/i18n'

export type TagLevel = 1 | 2 | 3 | 4 | 5

export type PersonValue = {
  /** 人脉可触达与关系密度，0–100 */
  networkQuality: number
  tagLevel: TagLevel
  tagLevelName: string
  /** 标签维度得分，0–100 */
  tagScore: number
  /** 综合总价值（派生分，单位 E-Coin） */
  totalValue: number
}

export const ECOIN_UNIT = 'EHC'

export function formatECoinAmount(n: number, locale: Locale = 'en'): string {
  const rounded = Math.round(n)
  return new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(rounded)
}

/** 纯文本（分享、列表副文案） */
export function formatTotalValue(n: number, locale: Locale = 'en'): string {
  return `${formatECoinAmount(n, locale)} ${ECOIN_UNIT}`
}