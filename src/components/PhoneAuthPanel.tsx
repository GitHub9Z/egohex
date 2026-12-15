'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, ChevronRight, Loader2, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { H5StackBack } from '@/components/H5StackBack'
import { EgohexLogo } from '@/components/EgohexLogo'
import { SmsCodeField } from '@/components/SmsCodeField'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useH5Stack } from '@/hooks/useH5Stack'
import { focusInputSmooth } from '@/lib/focusInputSmooth'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { createLoginAccount, fetchPhoneAuthMode, loginWithSmsCode, selectLoginAccount } from '@/api/auth'
import { ApiError } from '@/api/http'
import { track } from '@/lib/analytics'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import type { PhoneAuthMode, PhoneAuthResult } from '@/types/auth'
import './PhoneAuthPanel.css'

type PhoneAuthPanelProps = {
  open: boolean
  onClose: () => void
  onRegistered?: (result: PhoneAuthResult) => void
  /** 登录/注册成功后回调，可用于恢复发起登录前的目标页面 */
  onLoggedIn?: () => void
}

type Step = 'phone' | 'code' | 'accounts'

function phoneDigits(raw: string) {
  return raw.replace(/\D/g, '').replace(/^86(?=1)/, '')
}

function validPhone(raw: string) {
  return /^1[3-9]\d{9}$/.test(raw)
}

export function PhoneAuthPanel({ open, onClose, onRegistered, onLoggedIn }: PhoneAuthPanelProps) {
  const { login } = useAuth()
  const { m } = useLocale()
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [mode, setMode] = useState<PhoneAuthMode>('register')
  const [ticket, setTicket] = useState('')
  const [accounts, setAccounts] = useState<{ id: string; displayName: string; image?: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [phoneTouched, setPhoneTouched] = useState(false)

  useEffect(() => {
    if (!open) return
    setStep('phone')
    setPhone('')
    setCode('')
    setMode('register')
    setTicket('')
    setAccounts([])
    setError(null)
    setPhoneTouched(false)
  }, [open])

  const phoneOk = validPhone(phone)
  const codeOk = code.length === 6
  const phoneHint = phoneTouched && !phoneOk ? m.auth.phoneInvalid : null

  const describeError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError) {
        if (e.status === 429) return m.auth.errTooMany
        if (e.status === 401) return m.auth.errCode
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
      setStep('code')
    } catch (e) {
      setError(describeError(e))
    } finally {
      setBusy(false)
    }
  }

  const finishAuth = (result: PhoneAuthResult) => {
    login(result)
    track(result.isNewUser ? 'auth.register' : 'auth.login')
    onLoggedIn?.()
    onClose()
    if (result.isNewUser) onRegistered?.(result)
  }

  const handleSubmit = async () => {
    if (busy) return
    if (!codeOk) return
    setError(null)
    setBusy(true)
    try {
      const result = await loginWithSmsCode(phone, code)
      if ('requiresAccountSelection' in result) {
        setTicket(result.ticket)
        setAccounts(result.accounts)
        setStep('accounts')
        return
      }
      finishAuth(result)
    } catch (e) {
      setError(describeError(e))
    } finally {
      setBusy(false)
    }
  }

  const chooseAccount = async (accountId: string) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      finishAuth(await selectLoginAccount(ticket, accountId))
    } catch (e) {
      setError(describeError(e))
    } finally {
      setBusy(false)
    }
  }

  const createAccount = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      finishAuth(await createLoginAccount(ticket))
    } catch (e) {
      setError(describeError(e))
    } finally {
      setBusy(false)
    }
  }

  const title =
    step === 'accounts'
      ? m.auth.chooseAccount
      : step === 'phone'
        ? m.auth.title
        : mode === 'register'
          ? m.auth.titleRegister
          : m.auth.titleLogin
  const desc =
    step === 'accounts'
      ? m.auth.accountHint
      : step === 'phone'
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
    step === 'phone' ? m.social.auth.sendCode : mode === 'register' ? m.auth.submitRegister : m.auth.submitLogin
  const busyLabel = step === 'phone' ? m.auth.checking : m.auth.submitting
  const canSubmit = step === 'phone' ? phoneOk : codeOk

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
            className="phone-auth-dialog"
            initial={h5Stack ? false : { opacity: 0, y: 16, scale: 0.97 }}
            animate={h5Stack ? undefined : { opacity: 1, y: 0, scale: 1 }}
            exit={h5Stack ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-auth-title"
          >
            <div className="phone-auth-brand">
              <div className="phone-auth-wordmark">
                <span aria-hidden="true"><EgohexLogo size={34} /></span> EgoHex
              </div>
              <div className="phone-auth-orbit" aria-hidden="true">
                <svg viewBox="0 0 360 320" fill="none">
                  <g transform="rotate(-28 180 160)" stroke="currentColor" strokeWidth=".8">
                    <circle cx="180" cy="160" r="122" />
                    {[28, 55, 79, 99, 114].map((radius) => (
                      <g key={radius}>
                        <ellipse cx="180" cy="160" rx={radius} ry="122" />
                        <ellipse cx="180" cy="160" rx="122" ry={radius} />
                      </g>
                    ))}
                    <ellipse cx="180" cy="160" rx="192" ry="57" stroke="#aff5ca" />
                    <ellipse cx="180" cy="160" rx="164" ry="85" transform="rotate(64 180 160)" />
                    {[[30, 196], [112, 107], [236, 214], [346, 131], [180, 38], [302, 160]].map(([cx, cy]) => (
                      <g key={cx} fill="#d7ffb5" stroke="none">
                        <circle cx={cx} cy={cy} r="10" opacity=".15" />
                        <circle cx={cx} cy={cy} r="4" />
                      </g>
                    ))}
                  </g>
                </svg>
              </div>
              <p>{m.auth.brandLead}<br />{m.auth.brandEnd}</p>
            </div>
            {h5Stack ? (
              <H5StackBack className="phone-auth-back" onClick={tryClose} label={m.nav.back} disabled={busy} />
            ) : (
              <button type="button" className="phone-auth-close" aria-label={m.auth.cancel} onClick={tryClose} disabled={busy}>
                <X size={19} aria-hidden />
              </button>
            )}
            <form
              className="phone-auth-form"
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                if (step === 'accounts') return
                void (step === 'phone' ? handleNext() : handleSubmit())
              }}
            >
              <h2 id="phone-auth-title" aria-live="polite">{title}</h2>
              <p className="phone-auth-desc">{desc}</p>
              {step === 'phone' ? (
                <label className="phone-auth-field">
                  <span>{m.auth.phone}</span>
                  <span className="phone-auth-number">
                    <span>+86</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder={m.auth.phonePlaceholder}
                      value={phone}
                      readOnly={busy}
                      onChange={(e) => {
                        setPhone(phoneDigits(e.target.value))
                        setError(null)
                      }}
                      onBlur={() => setPhoneTouched(true)}
                      onFocus={(e) => focusInputSmooth(e.currentTarget)}
                      autoFocus={!h5Stack}
                      aria-invalid={Boolean(phoneHint)}
                      aria-describedby={phoneHint ? 'phone-auth-phone-hint' : undefined}
                    />
                  </span>
                  {phoneHint ? (
                    <span id="phone-auth-phone-hint" className="phone-auth-hint--error" role="alert">
                      {phoneHint}
                    </span>
                  ) : null}
                </label>
              ) : (
                <>
                  <p className="phone-auth-phone-readonly" aria-live="polite">
                    <span>+86 {phone.replace(/(\d{3})(\d{4})(\d{4})/, '$1 $2 $3')}</span>
                    <button
                      type="button"
                      className="phone-auth-change"
                      disabled={busy}
                      onClick={() => {
                        setStep('phone')
                        setCode('')
                        setTicket('')
                        setAccounts([])
                        setError(null)
                      }}
                    >
                      {m.auth.changePhone}
                    </button>
                  </p>
                  {step === 'code' ? (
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

              {step === 'accounts' ? (
                <div className="phone-auth-accounts">
                  {accounts.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className="phone-auth-account"
                      disabled={busy}
                      onClick={() => void chooseAccount(a.id)}
                    >
                      {a.image ? (
                        <img src={a.image} alt="" />
                      ) : (
                        <span className="phone-auth-account__ph" aria-hidden="true">
                          {Array.from(a.displayName)[0]}
                        </span>
                      )}
                      <strong>{a.displayName}</strong>
                      <ChevronRight size={18} aria-hidden />
                    </button>
                  ))}
                  <button type="button" className="phone-auth-account phone-auth-account--new" disabled={busy} onClick={() => void createAccount()}>
                    <Plus size={18} aria-hidden /> {m.auth.newAccount}
                  </button>
                </div>
              ) : null}

              {error ? (
                <p className="phone-auth-error" role="alert">
                  {error}
                </p>
              ) : null}

              {step !== 'accounts' ? (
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
                    <>
                      {submitLabel}
                      <ArrowRight size={18} aria-hidden />
                    </>
                  )}
                </button>
              ) : null}
            </form>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
