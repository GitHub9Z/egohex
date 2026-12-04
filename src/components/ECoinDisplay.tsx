import { useLocale } from '@/context/LocaleContext'
import type { Locale } from '@/i18n'
import { ECOIN_UNIT, formatECoinAmount } from '@/types/value'
import '@/styles/ecoin.css'

type ECoinVariant = 'hero' | 'card' | 'inline'

type ECoinDisplayProps = {
  value: number
  variant?: ECoinVariant
  locale?: Locale
  className?: string
  /** 金额右侧是否显示 E-Coin 字样 */
  showUnit?: boolean
}

export function ECoinDisplay({
  value,
  variant = 'hero',
  locale: localeProp,
  className = '',
  showUnit = true,
}: ECoinDisplayProps) {
  const { locale: ctxLocale } = useLocale()
  const locale = localeProp ?? ctxLocale
  const amount = formatECoinAmount(value, locale)

  return (
    <span
      className={`ecoin ecoin--${variant} value-figure value-figure--${variant} ${className}`.trim()}
      aria-label={`${amount} ${ECOIN_UNIT}`}
    >
      <span className="ecoin__amount">{amount}</span>
      {showUnit ? (
        <span className="ecoin__unit" aria-hidden>
          E-Coin
        </span>
      ) : null}
    </span>
  )
}