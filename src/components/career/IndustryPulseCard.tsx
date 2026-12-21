'use client'

import { Activity, ArrowUpRight, ChevronsUpDown } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { AvatarImage } from '@/components/AvatarImage'
import type { IndustryOverview } from '@/types/career'
import { CareerDuration, ExposureMeter } from './CareerVisual'
import { IndustryPickerSheet, type IndustryPickerOption } from './IndustryPickerSheet'
import { IndustryTrendSparkline } from './IndustryTrendSparkline'
import './IndustryPulseCard.css'

export type IndustrySwitch = {
  value: string
  mine: string
  options: IndustryPickerOption[]
  onChange: (industryId: string) => void
}

export function IndustryPulseCard({ overview, industrySwitch }: { overview: IndustryOverview; industrySwitch?: IndustrySwitch }) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const isMine = !industrySwitch || !industrySwitch.mine || industrySwitch.value === industrySwitch.mine
  const title = (
    <>
      <Activity size={18} strokeWidth={2.2} aria-hidden />
      <span className="industry-pulse__name-text">{overview.industryName}</span>
    </>
  )

  return (
    <section className="industry-pulse s-card" aria-label="行业现状">
      <div className="industry-pulse__report career-visual">
        <div className="industry-pulse__hero">
          <span className="career-crystal" aria-hidden />
          <span className="industry-pulse__eyebrow">{isMine ? '我的行业' : '正在浏览'}</span>
          {industrySwitch && industrySwitch.options.length ? (
            <>
              <button
                type="button"
                className="industry-pulse__title industry-pulse__title--switch"
                onClick={() => setPickerOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={pickerOpen}
                aria-label={`切换行业，当前：${overview.industryName}`}
              >
                {title}
                <ChevronsUpDown size={15} strokeWidth={2.2} className="industry-pulse__switch-icon" aria-hidden />
              </button>
              <IndustryPickerSheet
                open={pickerOpen}
                options={industrySwitch.options}
                value={industrySwitch.value}
                mine={industrySwitch.mine}
                onSelect={industrySwitch.onChange}
                onClose={() => setPickerOpen(false)}
              />
            </>
          ) : (
            <strong className="industry-pulse__title">{title}</strong>
          )}
          <span className="industry-pulse__label">行业寿命</span>
          <CareerDuration months={overview.months} />
          <IndustryTrendSparkline industryId={overview.industryId} />
        </div>
        <div className="industry-pulse__exposure">
          <span>AI 可替代任务</span>
          <ExposureMeter percent={overview.replacementPct} />
          <strong>{overview.replacementPct}%</strong>
        </div>
        <div className="industry-pulse__footer">
          <small title="基于 AIOE 行业暴露数据">AIOE 数据</small>
          <Link href={`/industry/all?industryId=${encodeURIComponent(overview.industryId)}`} className="industry-pulse__cta">
            所有行业 <ArrowUpRight size={16} strokeWidth={2} aria-hidden />
          </Link>
          <Link href="/career" className="industry-pulse__cta">
            职业体检 <ArrowUpRight size={16} strokeWidth={2} aria-hidden />
          </Link>
        </div>
      </div>
      <div className="industry-pulse__board">
        <div className="industry-pulse__heading">
          <strong>行业影响力榜</strong>
          <span>
            {overview.viewerRank ? (
              <>我的排名 <b>{overview.viewerRank}</b> / {overview.userCount}</>
            ) : overview.userCount > 0 ? (
              <>共 {overview.userCount} 位同行</>
            ) : (
              <>暂无人上榜</>
            )}
          </span>
        </div>
        {overview.topUsers.length > 0 ? (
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
        ) : (
          <p className="industry-pulse__empty">还没有同行上榜，去做一次职业体检就能进入排名。</p>
        )}
      </div>
    </section>
  )
}
