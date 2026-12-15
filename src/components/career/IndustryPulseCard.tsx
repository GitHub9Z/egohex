'use client'

import Link from 'next/link'
import { AvatarImage } from '@/components/AvatarImage'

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
        <Link href="/career" className="industry-pulse__report">职业体检 →</Link>
      </div>
      <div className="industry-pulse__hero">
        <span>行业基准续航</span>
        <strong>{monthsText(overview.months)}</strong>
        <small>基于 AIOE 行业暴露数据校准</small>
      </div>
      <p className="industry-pulse__rank-hint">
        {overview.viewerRank ? (
          <>行业排名 <b>{overview.viewerRank} / {overview.userCount}</b></>
        ) : (
          <>{overview.userCount} 位同行已参与测算</>
        )}
      </p>
      {overview.topUsers.length ? (
        <div className="industry-pulse__people">
          {overview.topUsers.map((person) => (
            <Link key={person.id} href={`/u/${person.id}`} className="industry-pulse__person">
              <div className="industry-pulse__person-top">
                <AvatarImage src={person.image} alt="" className="industry-pulse__avatar" />
                <span className="industry-pulse__rank">#{person.rank}</span>
              </div>
              <span className="industry-pulse__name">{person.name}</span>
              <span className="industry-pulse__score">影响力 {person.authority}</span>
            </Link>
          ))}
        </div>
      ) : null}
    </section>

  )
}
