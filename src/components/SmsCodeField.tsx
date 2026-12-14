'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { sendSmsCode } from '@/api/auth'
import { useLocale } from '@/context/LocaleContext'

type Props = {
  phone: string
  value: string
  onChange: (v: string) => void
  /** 外层传入的 label / input 样式类，复用登录弹窗和邀请页各自的表单样式 */
  fieldClassName: string
  disabled?: boolean
}

const CODE_LENGTH = 6

/** 新号注册、老号首次设密码时验证手机号归属；进入后自动发送一次验证码 */
export function SmsCodeField({ phone, value, onChange, fieldClassName, disabled = false }: Props) {
  const { m } = useLocale()
  const a = m.social.auth
  const [countdown, setCountdown] = useState(0)
  const [sending, setSending] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputs = useRef<Array<HTMLInputElement | null>>([])
  const autoSent = useRef(false)

  useEffect(() => {
    if (countdown <= 0) return
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 1000)
    return () => window.clearTimeout(t)
  }, [countdown])

  const send = async () => {
    if (sending || disabled || countdown > 0) return
    setSending(true)
    setError(null)
    setNote(null)
    try {
      const res = await sendSmsCode(phone)
      setCountdown(60)
      if (res.mockCode) {
        onChange(res.mockCode)
        setNote(a.devCode(res.mockCode))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : m.auth.sendFailed)
    } finally {
      setSending(false)
    }
  }

  useEffect(() => {
    if (autoSent.current || disabled) return
    autoSent.current = true
    void send()
    // 进入验证码步骤后自动发送一次，等待外层 busy 结束
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled])

  const digits = Array.from({ length: CODE_LENGTH }, (_, i) => value[i] ?? '')

  const setAt = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '')
    const arr = Array.from({ length: CODE_LENGTH }, (_, i) => value[i] ?? '')
    if (!clean) {
      arr[index] = ''
      onChange(arr.join(''))
      return
    }
    for (let i = 0; i < clean.length && index + i < CODE_LENGTH; i++) {
      arr[index + i] = clean[i]!
    }
    onChange(arr.join('').slice(0, CODE_LENGTH))
    const nextIndex = Math.min(CODE_LENGTH - 1, index + clean.length)
    inputs.current[nextIndex]?.focus()
  }

  const onKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      e.preventDefault()
      const arr = [...digits]
      arr[index - 1] = ''
      onChange(arr.join(''))
      inputs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
      inputs.current[index + 1]?.focus()
    }
  }

  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const clean = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, CODE_LENGTH)
    if (!clean) return
    onChange(clean)
    inputs.current[Math.min(CODE_LENGTH - 1, clean.length - 1)]?.focus()
  }

  return (
    <div className={fieldClassName}>
      <span>{a.code}</span>
      <div className="sms-code-field">
        <div className="sms-code-field__boxes" role="group" aria-label={a.code}>
          {digits.map((digit, i) => (
            <input
              key={i}
              ref={(el) => { inputs.current[i] = el }}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              value={digit}
              maxLength={1}
              disabled={disabled || sending}
              autoFocus={i === 0}
              aria-label={`${a.code} ${i + 1}`}
              onChange={(e) => setAt(i, e.target.value)}
              onKeyDown={(e) => onKeyDown(i, e)}
              onPaste={onPaste}
            />
          ))}
        </div>
        <div className="sms-code-field__foot">
          {error ? (
            <span className="sms-code-field__note sms-code-field__note--error" role="alert">
              {error}
            </span>
          ) : note ? (
            <span className="sms-code-field__note" role="status">{note}</span>
          ) : <span />}
          <button
            type="button"
            className="sms-code-field__send"
            disabled={disabled || sending || countdown > 0}
            aria-busy={sending}
            onClick={() => void send()}
          >
            {sending ? (
              <Loader2 className="auth-spinner" size={13} aria-hidden />
            ) : countdown > 0 ? (
              a.resendIn(countdown)
            ) : (
              a.sendCode
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
