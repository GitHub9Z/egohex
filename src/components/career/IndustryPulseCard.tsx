'use client'

import { Activity, ArrowUpRight } from 'lucide-react'
import Link from 'next/link'
import { AvatarImage } from '@/components/AvatarImage'
import type { IndustryOverview } from '@/types/career'
import { CareerDuration, ExposureMeter } from './CareerVisual'
import './IndustryPulseCard.css'

export function IndustryPulseCard({ overview }: { overview: IndustryOverview }) {
  return (
    <section className="industry-pulse s-card" aria-label="行业现状">
      <Link href="/career" className="industry-pulse__report career-visual">
        <div className="industry-pulse__hero">
          <span className="career-crystal" aria-hidden />
          <strong className="industry-pulse__title">
            <Activity size={20} strokeWidth={2.2} aria-hidden />
            {overview.industryName}
          </strong>
          <span className="industry-pulse__label">行业基准续航</span>
          <CareerDuration months={overview.months} />
        </div>
        <div className="industry-pulse__exposure">
          <span>AI 可替代任务</span>
          <ExposureMeter percent={overview.replacementPct} />
          <strong>{overview.replacementPct}%</strong>
        </div>
        <div className="industry-pulse__footer">
          <small>基于 AIOE 行业暴露数据</small>
          <span>职业体检 <ArrowUpRight size={16} strokeWidth={2} aria-hidden /></span>
        </div>
      </Link>
      <div className="industry-pulse__board">
        <div className="industry-pulse__heading">
          <strong>行业影响力榜</strong>
          <span>
            {overview.viewerRank ? (
              <>我的排名 <b>{overview.viewerRank}</b> / {overview.userCount}</>
            ) : (
              <>{overview.userCount} 位同行已参与测算</>
            )}
          </span>
        </div>
        {overview.topUsers.length > 0 && (
          <div className="industry-pulse__people">
            {overview.topUsers.map((person) => (
              <Link key={person.id} href={`/u/${person.id}`} className="industry-pulse__person">
                <span className="industry-pulse__rank" aria-label={`第 ${person.rank} 名`}>
                  {String(person.rank).padStart(2, '0')}
                </span>
                <AvatarImage src={person.image} alt="" className="industry-pulse__avatar" />
                <span className="industry-pulse__name">{person.name}</span>
                <span className="industry-pulse__score">影响力 <b>{person.authority}</b></span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
