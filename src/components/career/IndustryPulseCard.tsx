'use client'

import Link from 'next/link'
import { AvatarImage } from '@/components/AvatarImage'
import { bioFirstLine } from '@/lib/bioDisplay'
import type { IndustryOverview } from '@/types/career'
import './IndustryPulseCard.css'

function monthsText(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  if (years <= 0) return `${Math.max(1, rest)} 个月`
  return rest ? `${years} 年 ${rest} 个月` : `${years} 年`
}

export function IndustryPulseCard({ overview }: { overview: IndustryOverview }) {
  const exposure = overview.replacementPct >= 65 ? '高暴露' : overview.replacementPct >= 45 ? '中高暴露' : '相对稳健'
  const mainMonths = overview.viewerMonths ?? overview.months
  const mainLabel = overview.viewerMonths ? '我的职业续航' : '行业基准续航'
  return (
    <section className="industry-pulse s-card" aria-label="行业现状">
      <div className="industry-pulse__head">
        <div className="industry-pulse__eyebrow">
          行业现状
          <span className={`industry-pulse__level${overview.replacementPct >= 65 ? ' is-high' : ''}`}>{exposure}</span>
        </div>
        <Link href="/career" className="industry-pulse__more">我的体检</Link>
      </div>
      <div className="industry-pulse__title">
        <strong>{overview.industryName}</strong>
        <span>{overview.industryPath.join(' / ')}</span>
      </div>
      <div className="industry-pulse__hero">
        <span>{mainLabel}</span>
        <strong>{monthsText(mainMonths)}</strong>
        <small>
          {overview.viewerMonths
            ? `行业影响力 ${overview.viewerAuthority ?? 0}${overview.viewerRank ? ` · 行业第 ${overview.viewerRank}` : ''}`
            : '完成职业体检后显示个人结果'}
        </small>
      </div>
      <div className="industry-pulse__metrics">
        <div><span>AI 可替代任务</span><b>{overview.replacementPct}%</b></div>
        <div><span>基准续航</span><b>{monthsText(overview.months)}</b></div>
        <div><span>已测算同行</span><b>{overview.userCount}</b></div>
      </div>
      <div className="industry-pulse__people-head">
        <span>行业影响力排名</span>
        {overview.viewerRank ? <em>你排第 {overview.viewerRank} 位</em> : null}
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
              <span className="industry-pulse__bio">{bioFirstLine(person.bio || person.role)}</span>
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
