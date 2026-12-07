'use client'

import { useEffect, useState } from 'react'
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

/** 新号注册、老号首次设密码时验证手机号归属 */
export function SmsCodeField({ phone, value, onChange, fieldClassName, disabled = false }: Props) {
  const { m } = useLocale()
  const a = m.social.auth
  const [countdown, setCountdown] = useState(0)
  const [sending, setSending] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (countdown <= 0) return
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 1000)
    return () => window.clearTimeout(t)
  }, [countdown])

  const send = async () => {
    setSending(true)
    setError(null)
    setNote(null)
    try {
      const res = await sendSmsCode(phone)
      setCountdown(60)
      if (res.mockCode) {
        onChange(res.mockCode)
        setNote(a.devCode(res.mockCode))
      } else {
        setNote(a.codeSent)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : m.auth.sendFailed)
    } finally {
      setSending(false)
    }
  }

  return (
    <label className={fieldClassName}>
      <span>{a.code}</span>
      <span className="sms-code-field">
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder={a.codePlaceholder}
          value={value}
          maxLength={6}
          disabled={disabled || sending}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        />
        <button
          type="button"
          className="sms-code-field__send"
          disabled={disabled || sending || countdown > 0}
          aria-busy={sending}
          onClick={() => void send()}
        >
          {sending ? (
            <>
              <Loader2 className="auth-spinner" size={14} aria-hidden />
              <span className="sr-only">{a.sendCode}</span>
            </>
          ) : countdown > 0 ? (
            a.resendIn(countdown)
          ) : (
            a.sendCode
          )}
        </button>
      </span>
      {note ? (
        <span className="sms-code-field__note" role="status">
          {note}
        </span>
      ) : null}
      {error ? (
        <span className="sms-code-field__note sms-code-field__note--error" role="alert">
          {error}
        </span>
      ) : null}
    </label>
  )
}
