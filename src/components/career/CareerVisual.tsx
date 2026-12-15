import './CareerVisual.css'

export function CareerDuration({ months }: { months: number }) {
  const years = Math.floor(months / 12)
  const rest = months % 12
  return (
    <strong className="career-duration">
      {years > 0 && <span><b>{years}</b> 年</span>}
      {(years <= 0 || rest > 0) && <span><b>{Math.max(1, rest)}</b> 个月</span>}
    </strong>
  )
}

/** 百分比已在标尺旁用文本展示。 */
export function ExposureMeter({ percent }: { percent: number }) {
  return (
    <span className="career-meter" aria-hidden>
      <span style={{ width: `${percent}%` }} />
    </span>
  )
}
