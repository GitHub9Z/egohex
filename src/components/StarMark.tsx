import { Star } from 'lucide-react'
import './StarMark.css'

/** One glyph for the award and its spendable unit. The text is also the accessible label. */
export function StarMark({ amount, badge = false }: { amount?: number | string; badge?: boolean }) {
  return (
    <span className={badge ? 'eh-star eh-star--badge' : 'eh-star'}>
      <Star size="1.12em" fill="currentColor" stroke="none" aria-hidden="true" />
      {amount == null ? 'Star' : `${amount} Star`}
    </span>
  )
}
