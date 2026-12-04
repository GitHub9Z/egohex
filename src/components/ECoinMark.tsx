import { EgohexLogo } from '@/components/EgohexLogo'
import { ECOIN_UNIT } from '@/types/value'
import './ECoinMark.css'

type ECoinMarkProps = {
  size?: number
  variant?: 'panel' | 'inline'
  className?: string
}

export function ECoinMark({ size, variant = 'panel', className = '' }: ECoinMarkProps) {
  const dim = size ?? (variant === 'inline' ? 15 : 22)
  return (
    <span
      className={`ecoin-mark ecoin-mark--${variant} ${className}`.trim()}
      title={ECOIN_UNIT}
      aria-label={ECOIN_UNIT}
    >
      <EgohexLogo size={dim} tone="on-dark" title={ECOIN_UNIT} />
    </span>
  )
}