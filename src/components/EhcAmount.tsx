import { formatECoinAmount } from '@/types/value'
import './EhcAmount.css'

type Props = {
  value: number
  className?: string
  /** 只显示单位，不显示数字 */
  unitOnly?: boolean
}

/** EHC 单位统一走 EgoHex wordmark 字体，避免散落的普通文本字体 */
export function EhcAmount({ value, className, unitOnly = false }: Props) {
  return (
    <span className={`ehc-amount${className ? ` ${className}` : ''}`}>
      {unitOnly ? null : <span className="ehc-amount__num">{formatECoinAmount(value)}</span>}
      <span className="ehc-unit">EHC</span>
    </span>
  )
}

export function EhcUnit() {
  return <span className="ehc-unit">EHC</span>
}
