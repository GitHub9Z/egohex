'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { annualWan, duration, type ComparisonRow, type IndustryPoint } from './industryComparisonData'

type Dot = IndustryPoint & { x: number; y: number }
type Label = { x: number; y: number; width: number; row: ComparisonRow }

/** 优先给当前行业标注，其余只标一级行业，并避开散点和已经排好的文字。 */
function placeLabels(dots: Dot[], selected: ComparisonRow, width: number, bottom: number) {
  const labels: Label[] = []
  const active = dots.find((dot) => dot.rows.includes(selected))!
  for (const dot of [active, ...dots.filter((dot) => dot !== active)]) {
    const row = dot === active ? selected : dot.rows.find((r) => !r.parentId && r.industryId !== 'other')
    if (!row) continue
    const w = Math.min(row.name.length * 12 + 12, width - 40)
    const x = Math.max(26, Math.min(dot.x - w / 2, width - w - 2))
    for (const y of [dot.y - 32, dot.y + 10]) {
      if (y < 0 || y + 21 > bottom) continue
      if (labels.some((l) => l.x < x + w + 4 && x < l.x + l.width + 4 && Math.abs(y - l.y) < 26)) continue
      if (dots.some((d) => d.x > x - 7 && d.x < x + w + 7 && d.y > y - 7 && d.y < y + 28)) continue
      labels.push({ x, y, width: w, row })
      break
    }
    if (labels.length >= (width < 430 ? 5 : 9)) break
  }
  return labels
}

type Props = {
  points: IndustryPoint[]
  selected: ComparisonRow
  onSelect: (row: ComparisonRow) => void
}

export function IndustryScatter({ points, selected, onSelect }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const [{ width, height }, resize] = useState({ width: 340, height: 280 })
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width) resize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(svg.current!)
    return () => observer.disconnect()
  }, [])

  const left = 25,
    bottom = height - 26,
    right = width - 13
  const startYear = points.some((p) => p.months < 24) ? 0 : 2
  const x = (months: number) => left + ((months / 12 - startYear) / (10 - startYear)) * (right - left)
  const y = (annual: number) => bottom - ((annual / 10000 - 4) / 24) * (bottom - 8)
  const dots = points.map((p) => ({ ...p, x: x(p.months), y: y(p.annual) }))
  const cx = x(selected.months),
    cy = y(selected.annual)
  const labels = placeLabels(dots, selected, width, bottom)

  // 使用真实坐标的最近邻扩大触控命中区域，避免相邻圆点的透明热区互相遮挡。
  function pick(event: MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const px = event.clientX - rect.left,
      py = event.clientY - rect.top
    let closest: Dot | undefined
    let radius = 20
    for (const dot of dots) {
      const distance = Math.hypot(dot.x - px, dot.y - py)
      if (distance < radius) {
        closest = dot
        radius = distance
      }
    }
    if (!closest) return
    const rows = closest.rows
    onSelect(rows[(rows.indexOf(selected) + 1) % rows.length]!)
  }

  return (
    <div className="industry-plot">
      <div className="industry-plot__axis">税前年薪（万元）</div>
      <svg
        ref={svg}
        onClick={pick}
        role="img"
        aria-label={`行业薪资与寿命散点图，已选${selected.name}，年薪参考${annualWan(selected.annual)}万元，行业寿命${duration(selected.months)}。可通过行业列表选择各点。`}
      >
        {[5, 10, 15, 20, 25].map((tick) => (
          <g key={tick} transform={`translate(0 ${y(tick * 10000)})`}>
            <line x1={left} x2={right} />
            <text x={left - 8} y={4} textAnchor="end">
              {tick}
            </text>
          </g>
        ))}
        {[0, 2, 4, 6, 8, 10]
          .filter((year) => year >= startYear)
          .map((year) => (
            <g key={year} transform={`translate(${x(year * 12)} 0)`}>
              <line y1={8} y2={bottom} />
              <text y={bottom + 18} textAnchor="middle">
                {year}
              </text>
            </g>
          ))}
        <path d={`M${left} 8 V${bottom} H${right}`} stroke="#afd9cb77" fill="none" />
        <path d={`M${left} ${cy} H${cx} V${bottom}`} stroke="#ffdb88" strokeDasharray="3 4" fill="none" />
        {dots.map((dot) => (
          <circle
            key={dot.rows[0]!.industryId}
            cx={dot.x}
            cy={dot.y}
            r={dot.rows.length > 1 ? 5.5 : 3.7}
            className="industry-plot__dot"
          >
            <title>
              {dot.rows.map((row) => row.name).join('、')} · {annualWan(dot.annual)} 万元/年 ·{' '}
              {duration(dot.months)}
            </title>
          </circle>
        ))}
        <circle cx={cx} cy={cy} r={11} fill="#ffd47f36" pointerEvents="none" />
        <circle
          cx={cx}
          cy={cy}
          r={5.5}
          fill="#ffda84"
          stroke="#17372a"
          strokeWidth={1.5}
          pointerEvents="none"
        />
        {labels.map((label) => (
          <g
            key={label.row.industryId}
            transform={`translate(${label.x} ${label.y})`}
            className="industry-plot__label"
            onClick={(event) => {
              event.stopPropagation()
              onSelect(label.row)
            }}
          >
            {label.row === selected && <rect width={label.width} height={21} rx={5} fill="#ffda84" />}
            <text
              x={label.width / 2}
              y={14.5}
              textAnchor="middle"
              fill={label.row === selected ? '#18372c' : '#cceddf'}
            >
              {label.row.name}
            </text>
          </g>
        ))}
      </svg>
      <div className="industry-plot__foot">
        <span>
          <i /> 单个行业
        </span>
        <span>
          <i /> 多个行业
        </span>
        <span>行业寿命（年）</span>
      </div>
    </div>
  )
}
