'use client'

import { useRef, useState } from 'react'
import { useLocale } from '@/context/LocaleContext'
import { smsDigitIndex, smsDigits } from '@/lib/phoneInput'
import './SmsCodeField.css'

type Props = {
  value: string
  onChange: (value: string) => void
  countdown: number
  mockCode?: string
  onResend: () => void
  disabled: boolean
  invalid?: boolean
  errorId?: string
  label?: string
}

/** 一个真实输入框承接短信自动填充、选区和粘贴；六格只负责显示。 */
export function SmsCodeField({ value, onChange, countdown, mockCode, onResend, disabled, invalid, errorId, label }: Props) {
  const { m } = useLocale()
  const a = m.social.auth
  const codeLabel = label ?? a.code
  const input = useRef<HTMLInputElement>(null)
  const [cursor, setCursor] = useState(value.length)

  return (
    <div className="sms-code-field">
      <div className="sms-code-field__row">
        <span>{codeLabel}</span>
        <button
          type="button"
          className="sms-code-field__send"
          disabled={disabled || countdown > 0}
          onClick={() => {
            input.current?.focus()
            onResend()
          }}
        >
          {countdown > 0 ? a.resendIn(countdown) : m.auth.resend}
        </button>
      </div>
      <div className="sms-code-field__boxes">
        <input
          ref={input}
          className="sms-code-field__input"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          enterKeyHint="done"
          value={value}
          readOnly={disabled}
          aria-label={codeLabel}
          aria-invalid={invalid}
          aria-describedby={errorId}
          onClick={(e) => {
            // 让 Safari 先完成原生点按聚焦，之后只调整已有数字的选区。
            if (disabled || !value || e.detail === 0) return
            const field = e.currentTarget
            const { left, width } = field.getBoundingClientRect()
            const index = smsDigitIndex(e.clientX - left, width, value.length)
            field.setSelectionRange(index, index + 1)
            setCursor(index)
          }}
          onSelect={(e) => setCursor(e.currentTarget.selectionStart ?? value.length)}
          onChange={(e) => {
            const next = smsDigits(e.target.value)
            setCursor(next.length)
            onChange(next)
          }}
          onPaste={(e) => {
            e.preventDefault()
            if (disabled) return
            const pasted = smsDigits(e.clipboardData.getData('text'))
            if (!pasted) return
            setCursor(pasted.length)
            onChange(pasted)
          }}
        />
        {Array.from({ length: 6 }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={i === Math.min(cursor, value.length, 5) ? 'is-current' : undefined}
          >
            {value[i]}
          </span>
        ))}
      </div>
      {mockCode ? <span className="sms-code-field__note" role="status">{a.devCode(mockCode)}</span> : null}
    </div>
  )
}
