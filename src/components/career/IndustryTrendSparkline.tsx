'use client'

import { useEffect, useState } from 'react'
import { api } from '@/api/http'
import type { IndustryTrendPoint } from '@/types/events'
import { formatImpactMonths, impactArrow, impactDirection } from './industryEventFormat'

const W = 120
const H = 28

/** 深色行业卡里的行业寿命走势：每个事件是一级台阶；没有事件影响时不渲染 */
export function IndustryTrendSparkline({ industryId }: { industryId: string }) {
  const [points, setPoints] = useState<IndustryTrendPoint[]>([])

  useEffect(() => {
    if (!industryId) return
    let active = true
    setPoints([])
    void api<{ points: IndustryTrendPoint[] }>(`/api/career/industry-trend?industryId=${encodeURIComponent(industryId)}`)
      .then((data) => { if (active) setPoints(data.points ?? []) })
      .catch(() => {})
    return () => { active = false }
  }, [industryId])

  const eventCount = points.filter((p) => p.eventId).length
  if (points.length < 2 || !eventCount) return null

  const values = points.map((p) => p.months)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const delta = points[points.length - 1]!.months - points[0]!.months
  const x = (i: number) => (i / (points.length - 1)) * W
  const y = (months: number) => (max === min ? H / 2 : H - 3 - ((months - min) / span) * (H - 6))
  const steps = points.flatMap((p, i) =>
    i === 0 ? [[x(0), y(p.months)]] : [[x(i), y(points[i - 1]!.months)], [x(i), y(p.months)]],
  )
  const line = steps.map(([px, py]) => `${px!.toFixed(1)},${py!.toFixed(1)}`).join(' ')
  const end = steps[steps.length - 1]!
  const dir = impactDirection(delta)

  return (
    <div className="industry-trend" data-trend={dir}>
      <svg viewBox={`-3 -3 ${W + 6} ${H + 3}`} aria-hidden>
        <defs>
          <linearGradient id="industry-trend-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.3" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={`0,${H} ${line} ${W},${H}`} fill="url(#industry-trend-fill)" />
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={end[0]} cy={end[1]} r="2.4" fill="currentColor" />
      </svg>
      <b title={`${eventCount} 个事件累计`}>{delta ? `${impactArrow(delta)}${formatImpactMonths(delta)}` : '持平'}</b>
    </div>
  )
}
