'use client'

import { useEffect, useState } from 'react'
import { api } from '@/api/http'
import type { IndustryTrendPoint } from '@/types/events'

const W = 120
const H = 28

/** 深色行业卡里的基准续航迷你走势；没有波动时不渲染 */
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

  const values = points.map((p) => p.months)
  const min = Math.min(...values)
  const max = Math.max(...values)
  if (points.length < 2 || min === max) return null

  const first = points[0]!
  const latest = points[points.length - 1]!
  const delta = latest.months - first.months
  const days = Math.max(1, Math.round((Date.parse(latest.date) - Date.parse(first.date)) / 86_400_000))
  const coords = points.map((p, i) => [
    (i / (points.length - 1)) * W,
    H - 3 - ((p.months - min) / (max - min)) * (H - 6),
  ] as const)
  const line = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const [lx, ly] = coords[coords.length - 1]!

  return (
    <div className="industry-trend" data-trend={delta < 0 ? 'down' : 'up'}>
      <svg viewBox={`-3 -3 ${W + 6} ${H + 3}`} aria-hidden>
        <defs>
          <linearGradient id="industry-trend-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.32" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={`0,${H} ${line} ${W},${H}`} fill="url(#industry-trend-fill)" />
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={lx} cy={ly} r="2.4" fill="currentColor" />
      </svg>
      <span>
        近 {days} 天 <b>{delta > 0 ? '+' : ''}{delta} 个月</b>
      </span>
    </div>
  )
}
