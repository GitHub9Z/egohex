import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { sendSmsCode, verifySmsCode } from '@/api/auth'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import './PhoneAuthPanel.css'

type PhoneAuthPanelProps = {
  open: boolean
  onClose: () => void
}

export function PhoneAuthPanel({ open, onClose }: PhoneAuthPanelProps) {
  const { login } = useAuth()
  const { m } = useLocale()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [sending, setSending] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mockHint, setMockHint] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      setError(null)
      setMockHint(null)
      return
    }
    setCode('')
    setError(null)
    setMockHint(null)
  }, [open])

  useEffect(() => {
    if (countdown <= 0) return
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 1000)
    return () => window.clearTimeout(t)
  }, [countdown])

  const handleSendCode = async () => {
    setError(null)
    setMockHint(null)
    setSending(true)
    try {
      const res = await sendSmsCode(phone)
      setCountdown(60)
      if (res.mockCode) {
        setMockHint(m.auth.mockCode(res.mockCode))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : m.auth.sendFailed)
    } finally {
      setSending(false)
    }
  }

  const handleSubmit = async () => {
    setError(null)
    setSubmitting(true)
    try {
      const result = await verifySmsCode(phone, code)
      login(result)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : m.auth.verifyFailed)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="phone-auth-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="phone-auth-card"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-labelledby="phone-auth-title"
          >
            <h2 id="phone-auth-title" className="phone-auth-title">
              {m.auth.title}
            </h2>
            <p className="phone-auth-desc">{m.auth.desc}</p>

            <label className="phone-auth-field">
              <span>{m.auth.phone}</span>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                placeholder={m.auth.phonePlaceholder}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={13}
              />
            </label>

            <div className="phone-auth-row">
              <label className="phone-auth-field phone-auth-field--grow">
                <span>{m.auth.code}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder={m.auth.codePlaceholder}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  maxLength={6}
                />
              </label>
              <button
                type="button"
                className="phone-auth-send"
                disabled={sending || countdown > 0 || phone.replace(/\D/g, '').length < 11}
                onClick={handleSendCode}
              >
                {countdown > 0 ? `${countdown}s` : sending ? m.auth.sending : m.auth.sendCode}
              </button>
            </div>

            {mockHint ? <p className="phone-auth-mock">{mockHint}</p> : null}
            {error ? (
              <p className="phone-auth-error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="phone-auth-actions">
              <button
                type="button"
                className="phone-auth-primary"
                disabled={submitting || code.length < 6}
                onClick={handleSubmit}
              >
                {submitting ? m.auth.verifying : m.auth.submit}
              </button>
              <button type="button" className="phone-auth-ghost" onClick={onClose}>
                {m.auth.cancel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}