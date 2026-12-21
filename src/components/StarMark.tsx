import { Flame } from 'lucide-react'
import './StarMark.css'

/** One glyph for the award and its spendable unit. The text is also the accessible label. */
export function StarMark({
  amount,
  badge = false,
  unit = '火花',
}: {
  amount?: number | string
  badge?: boolean
  unit?: string
}) {
  return (
    <span className={badge ? 'eh-star eh-star--badge' : 'eh-star'}>
      <Flame size="1.12em" fill="currentColor" stroke="none" aria-hidden="true" />
      {amount == null ? unit : `${amount} ${unit}`}
    </span>
  )
}
