'use client'

import type { IndustryOverview } from '@/types/career'
import './IndustryPulseCard.css'

function monthsText(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  if (years <= 0) return `${Math.max(1, rest)} 个月`
  return rest ? `${years} 年 ${rest} 个月` : `${years} 年`
}

export function IndustryPulseCard({ overview }: { overview: IndustryOverview }) {
  return (
    <section className="industry-pulse s-card" aria-label="行业现状">
      <div className="industry-pulse__title">
        <strong>{overview.industryName}</strong>
        <span>AI 替代 {overview.replacementPct}%</span>
      </div>
      <div className="industry-pulse__hero">
        <span>行业基准续航</span>
        <strong>{monthsText(overview.months)}</strong>
        <small>基于 AIOE 行业暴露数据校准</small>
      </div>
      <p className="industry-pulse__rank-hint">
        {overview.viewerRank ? (
          <>行业排名 <b>#{overview.viewerRank} of {overview.userCount}</b> 同行</>
        ) : (
          <>{overview.userCount} 位同行已参与测算</>
        )}
      </p>
    </section>

  )
}
