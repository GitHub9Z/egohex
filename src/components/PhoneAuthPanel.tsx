import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useState } from 'react'
import { H5StackBack } from '@/components/H5StackBack'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useH5Stack } from '@/hooks/useH5Stack'
import { focusInputSmooth } from '@/lib/focusInputSmooth'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { fetchPhoneAuthMode, isCodeRequiredError, loginWithPhonePassword } from '@/api/auth'
import { SmsCodeField } from '@/components/SmsCodeField'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import type { PhoneAuthMode, PhoneAuthResult } from '@/types/auth'
import './PhoneAuthPanel.css'

type PhoneAuthPanelProps = {
  open: boolean
  onClose: () => void
  /** 注册成功（需完善名片） */
  onRegistered?: (result: PhoneAuthResult) => void
}

type Step = 'phone' | 'password'

function phoneDigits(raw: string) {
  return raw.replace(/\D/g, '')
}

export function PhoneAuthPanel({ open, onClose, onRegistered }: PhoneAuthPanelProps) {
  const { login } = useAuth()
  const { m } = useLocale()
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [mode, setMode] = useState<PhoneAuthMode>('register')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setStep('phone')
    setPhone('')
    setPassword('')
    setCode('')
    setMode('register')
    setError(null)
  }, [open])

  const phoneOk = phoneDigits(phone).length === 11
  const passwordOk = password.trim().length >= 6
  const codeOk = mode === 'login' || code.length === 6

  const handleNext = async () => {
    if (!phoneOk || busy) return
    setError(null)
    setBusy(true)
    try {
      const nextMode = await fetchPhoneAuthMode(phone)
      setMode(nextMode)
      setPassword('')
      setStep('password')
    } catch (e) {
      setError(e instanceof Error ? e.message : m.auth.sendFailed)
    } finally {
      setBusy(false)
    }
  }

  const handleSubmit = async () => {
    if (!passwordOk || !codeOk || busy) return
    setError(null)
    setBusy(true)
    try {
      const result = await loginWithPhonePassword(phone, password, undefined, mode === 'register' ? code : undefined)
      login(result)
      onClose()
      if (result.isNewUser) onRegistered?.(result)
    } catch (e) {
      // 服务端发现需要验证码（例如老账号首次设密码）时切到注册态
      if (isCodeRequiredError(e)) setMode('register')
      setError(e instanceof Error ? e.message : m.auth.verifyFailed)
    } finally {
      setBusy(false)
    }
  }

  const title =
    step === 'phone'
      ? m.auth.title
      : mode === 'register'
        ? m.auth.titleRegister
        : m.auth.titleLogin

  const desc =
    step === 'phone'
      ? m.auth.descPhone
      : mode === 'register'
        ? m.social.auth.descRegisterVerify
        : m.auth.descLogin

  const tryClose = useCallback(() => {
    if (!busy) onClose()
  }, [busy, onClose])

  useEscapeKey(open, tryClose)
  useBodyScrollLock(open)
  const h5Stack = useH5Stack()

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="phone-auth-backdrop"
          data-h5-stack={h5Stack ? '' : undefined}
          initial={h5Stack ? { x: '100%' } : { opacity: 0 }}
          animate={h5Stack ? { x: 0 } : { opacity: 1 }}
          exit={
            h5Stack
              ? { x: '100%', transition: h5StackExitTransition }
              : { opacity: 0 }
          }
          transition={h5Stack ? h5StackEnterTransition : undefined}
          onClick={h5Stack ? undefined : tryClose}
        >
          <motion.div
            className="phone-auth-card"
            initial={h5Stack ? false : { opacity: 0, y: 16, scale: 0.97 }}
            animate={h5Stack ? undefined : { opacity: 1, y: 0, scale: 1 }}
            exit={h5Stack ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-auth-title"
          >
            {h5Stack ? (
              <div className="phone-auth-stack-bar">
                <H5StackBack onClick={tryClose} label={m.nav.back} />
                <h2 id="phone-auth-title" className="h5-stack-nav-title">
                  {title}
                </h2>
              </div>
            ) : (
              <h2 id="phone-auth-title" className="phone-auth-title">
                {title}
              </h2>
            )}
            <p className="phone-auth-desc">{desc}</p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void (step === 'phone' ? handleNext() : handleSubmit())
              }}
            >

            {step === 'phone' ? (
              <label className="phone-auth-field">
                <span>{m.auth.phone}</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder={m.auth.phonePlaceholder}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onFocus={(e) => focusInputSmooth(e.currentTarget)}
                  maxLength={13}
                  autoFocus
                />
              </label>
            ) : (
              <>
                <p className="phone-auth-phone-readonly" aria-live="polite">
                  {phone.replace(/\D/g, '').replace(/(\d{3})(\d{4})(\d{4})/, '$1 $2 $3').trim() || phone}
                </p>
                <label className="phone-auth-field">
                  <span>{m.auth.password}</span>
                  <input
                    type="password"
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    placeholder={m.auth.passwordPlaceholder}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={(e) => focusInputSmooth(e.currentTarget)}
                    maxLength={72}
                    autoFocus
                  />
                </label>
                {mode === 'register' ? (
                  <SmsCodeField phone={phone} value={code} onChange={setCode} fieldClassName="phone-auth-field" disabled={busy} />
                ) : null}
              </>
            )}

            {error ? (
              <p className="phone-auth-error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="phone-auth-actions">
              {step === 'phone' ? (
                <button type="submit" className="phone-auth-primary" disabled={busy || !phoneOk}>
                  {busy ? m.auth.working : m.auth.next}
                </button>
              ) : (
                <>
                  <button type="submit" className="phone-auth-primary" disabled={busy || !passwordOk || !codeOk}>
                    {busy
                      ? m.auth.working
                      : mode === 'register'
                        ? m.auth.submitRegister
                        : m.auth.submitLogin}
                  </button>
                  <button
                    type="button"
                    className="phone-auth-ghost"
                    disabled={busy}
                    onClick={() => {
                      setStep('phone')
                      setPassword('')
                      setCode('')
                      setError(null)
                    }}
                  >
                    {m.auth.back}
                  </button>
                </>
              )}
              <button type="button" className="phone-auth-ghost" onClick={onClose} disabled={busy}>
                {m.auth.cancel}
              </button>
            </div>
            </form>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}