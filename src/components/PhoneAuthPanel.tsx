import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, Eye, EyeOff } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { H5StackBack } from '@/components/H5StackBack'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useH5Stack } from '@/hooks/useH5Stack'
import { focusInputSmooth } from '@/lib/focusInputSmooth'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { fetchPhoneAuthMode, isCodeRequiredError, loginWithPhonePassword } from '@/api/auth'
import { ApiError } from '@/api/http'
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

function validPhone(raw: string) {
  return /^1[3-9]\d{9}$/.test(phoneDigits(raw))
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
  const [showPassword, setShowPassword] = useState(false)
  const [phoneTouched, setPhoneTouched] = useState(false)
  const [passwordTouched, setPasswordTouched] = useState(false)

  useEffect(() => {
    if (!open) return
    setStep('phone')
    setPhone('')
    setPassword('')
    setCode('')
    setMode('register')
    setError(null)
    setShowPassword(false)
    setPhoneTouched(false)
    setPasswordTouched(false)
  }, [open])

  const phoneOk = validPhone(phone)
  const passwordOk = password.trim().length >= 6
  const codeOk = mode === 'login' || code.length === 6
  const phoneHint = phoneTouched && !phoneOk ? m.auth.phoneInvalid : null
  const passwordHint = passwordTouched && !passwordOk ? m.auth.passwordTooShort : null

  /** 把接口状态码换成用户能看懂的话，不直接抛服务端内部文案 */
  const describeError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError) {
        if (e.status === 429) return m.auth.errTooMany
        if (e.status === 401) return /验证码/.test(e.message) ? m.auth.errCode : m.auth.errCredentials
        if (e.status === 403 || e.status === 400) return e.message || m.auth.verifyFailed
        return m.auth.sendFailed
      }
      return m.auth.sendFailed
    },
    [m.auth],
  )

  const handleNext = async () => {
    if (busy) return
    setPhoneTouched(true)
    if (!phoneOk) return
    setError(null)
    setBusy(true)
    try {
      setMode(await fetchPhoneAuthMode(phone))
      setPassword('')
      setShowPassword(false)
      setStep('password')
    } catch (e) {
      setError(describeError(e))
    } finally {
      setBusy(false)
    }
  }

  const handleSubmit = async () => {
    if (busy) return
    setPasswordTouched(true)
    if (!passwordOk || !codeOk) return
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
      setError(describeError(e))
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

  const submitLabel =
    step === 'phone' ? m.auth.next : mode === 'register' ? m.auth.submitRegister : m.auth.submitLogin
  const busyLabel = step === 'phone' ? m.auth.checking : m.auth.submitting
  const canSubmit = step === 'phone' ? phoneOk : passwordOk && codeOk

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="phone-auth-backdrop"
          data-h5-stack={h5Stack ? '' : undefined}
          initial={h5Stack ? { x: '100%' } : { opacity: 0 }}
          animate={h5Stack ? { x: 0 } : { opacity: 1 }}
          exit={h5Stack ? { x: '100%', transition: h5StackExitTransition } : { opacity: 0 }}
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
              noValidate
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
                    onBlur={() => setPhoneTouched(true)}
                    onFocus={(e) => focusInputSmooth(e.currentTarget)}
                    maxLength={13}
                    autoFocus
                    aria-invalid={Boolean(phoneHint)}
                    aria-describedby={phoneHint ? 'phone-auth-phone-hint' : undefined}
                  />
                  {phoneHint ? (
                    <span id="phone-auth-phone-hint" className="phone-auth-hint phone-auth-hint--error">
                      {phoneHint}
                    </span>
                  ) : null}
                </label>
              ) : (
                <>
                  <p className="phone-auth-phone-readonly" aria-live="polite">
                    {phone.replace(/\D/g, '').replace(/(\d{3})(\d{4})(\d{4})/, '$1 $2 $3').trim() || phone}
                  </p>
                  <label className="phone-auth-field">
                    <span>{m.auth.password}</span>
                    <span className="phone-auth-input-wrap">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        placeholder={m.auth.passwordPlaceholder}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onBlur={() => setPasswordTouched(true)}
                        onFocus={(e) => focusInputSmooth(e.currentTarget)}
                        maxLength={72}
                        autoFocus
                        aria-invalid={Boolean(passwordHint)}
                        aria-describedby={passwordHint ? 'phone-auth-password-hint' : undefined}
                      />
                      <button
                        type="button"
                        className="phone-auth-eye"
                        aria-label={showPassword ? m.auth.hidePassword : m.auth.showPassword}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((v) => !v)}
                      >
                        {showPassword ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                      </button>
                    </span>
                    {passwordHint ? (
                      <span id="phone-auth-password-hint" className="phone-auth-hint phone-auth-hint--error">
                        {passwordHint}
                      </span>
                    ) : null}
                  </label>
                  {mode === 'register' ? (
                    <SmsCodeField
                      phone={phone}
                      value={code}
                      onChange={setCode}
                      fieldClassName="phone-auth-field"
                      disabled={busy}
                    />
                  ) : null}
                </>
              )}

              {error ? (
                <p className="phone-auth-error" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="phone-auth-actions">
                <button
                  type="submit"
                  className="phone-auth-primary"
                  disabled={busy || !canSubmit}
                  aria-busy={busy}
                >
                  {busy ? (
                    <>
                      <Loader2 className="auth-spinner" size={16} aria-hidden />
                      <span className="sr-only">{busyLabel}</span>
                    </>
                  ) : (
                    submitLabel
                  )}
                </button>
                <div className="phone-auth-links">
                  {step === 'password' ? (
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
                  ) : null}
                  <button type="button" className="phone-auth-ghost" onClick={onClose} disabled={busy}>
                    {m.auth.cancel}
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
