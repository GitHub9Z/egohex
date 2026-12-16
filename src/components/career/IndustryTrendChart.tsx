'use client'

import { useEffect, useState } from 'react'
import { api } from '@/api/http'
import type { IndustryTrendPoint } from '@/types/events'
import './IndustryTrendChart.css'

export function IndustryTrendChart({ industryId }: { industryId: string }) {
  const [points, setPoints] = useState<IndustryTrendPoint[]>([])

  useEffect(() => {
    if (!industryId) return
    let active = true
    void api<{ points: IndustryTrendPoint[] }>(`/api/career/industry-trend?industryId=${encodeURIComponent(industryId)}`)
      .then((data) => { if (active) setPoints(data.points ?? []) })
      .catch(() => { if (active) setPoints([]) })
    return () => { active = false }
  }, [industryId])

  if (!points.length) return null
  const values = points.map((p) => p.months)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(1, max - min)
  const w = 300
  const h = 74
  const coords = points.map((p, i) => {
    const x = points.length === 1 ? w / 2 : (i / (points.length - 1)) * w
    const y = h - 8 - ((p.months - min) / span) * (h - 20)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const latest = points[points.length - 1]

  return (
    <section className="industry-trend">
      <div className="industry-trend__head">
        <span>行业续航趋势</span>
        <em>{Math.round(latest.months / 12 * 10) / 10} 年基线 · {points.length} 个快照</em>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="industry-trend__chart" role="img" aria-label="行业基准续航趋势">
        {points.length > 1 ? (
          <polyline points={coords.join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        ) : null}
        {coords.map((c, i) => {
          const [x, y] = c.split(',').map(Number)
          return <circle key={i} cx={x} cy={y} r={i === coords.length - 1 ? 3.2 : 2} fill="currentColor" />
        })}
      </svg>
      <p className="industry-trend__note">按每日行业基准快照绘制，事件与个人行为不直接改写历史。</p>
    </section>
  )
}
