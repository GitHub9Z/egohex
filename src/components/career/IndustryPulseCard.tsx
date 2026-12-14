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
      </div>
      <div className="industry-pulse__metrics">
        <div>
          <span>行业基准续航</span>
          <b>{monthsText(overview.months)}</b>
        </div>
        <div>
          <span>已测算同行</span>
          <b>{overview.userCount}</b>
        </div>
        <div>
          <span>{overview.viewerRank ? '我的排名' : '影响力榜'}</span>
          <b>{overview.viewerRank ? `#${overview.viewerRank}` : `${overview.topUsers.length} 人`}</b>
        </div>
      </div>
      <div className="industry-pulse__people-head">
        <span>行业影响力排名</span>
        {overview.viewerAuthority !== null ? <em>我的影响力 {overview.viewerAuthority}</em> : null}
      </div>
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
      ) : (
        <p className="industry-pulse__empty">还没有完成体检的同行，先成为第一个。</p>
      )}
    </section>

  )
}
