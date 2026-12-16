'use client'

import { ArrowRight, Check, ChevronLeft, ChevronRight, CircleAlert, Loader2, Plus, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { createLoginAccount, loginWithEmailCode, loginWithSmsCode, selectLoginAccount } from '@/api/auth'
import { ApiError } from '@/api/http'
import { useLocale } from '@/context/LocaleContext'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useSmsCode } from '@/hooks/useSmsCode'
import { canStoreLogin } from '@/lib/authStorage'
import { formatMobile, isMainlandMobile, mobileDigits } from '@/lib/phoneInput'
import type { AccountSelectionResult, PhoneAuthResult } from '@/types/auth'
import { EgohexLogo } from './EgohexLogo'
import { SmsCodeField } from './SmsCodeField'
import './PhoneAuthPanel.css'

type Props = {
  onCancel: () => void
  onVerified: (result: PhoneAuthResult) => void
}

type Step = 'phone' | 'code' | 'accounts'

export function PhoneAuthPanel({ onCancel, onVerified }: Props) {
  const { m } = useLocale()
  const a = m.auth
  const dialog = useRef<HTMLDialogElement>(null)
  const phoneInput = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [selection, setSelection] = useState<AccountSelectionResult>()
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState('')
  const emailMode = phone.includes('@') || /[a-zA-Z]/.test(phone)
  const sms = useSmsCode(phone, emailMode ? 'email' : 'phone')
  const busy = pending !== null
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(phone.trim())
  const phoneOk = emailMode ? emailValid : isMainlandMobile(phone)
  const atIndex = phone.indexOf('@')
  const emailSuffix = atIndex >= 0 ? phone.slice(atIndex + 1).toLowerCase() : ''
  const EMAIL_SUFFIXES = ['qq.com', '163.com', 'gmail.com', 'outlook.com', '126.com', 'foxmail.com', 'icloud.com', 'sina.com', 'hotmail.com']
  const filteredSuffixes = EMAIL_SUFFIXES.filter((suffix) => !emailSuffix || suffix.startsWith(emailSuffix))
  const suffixOptions = filteredSuffixes.length ? filteredSuffixes : EMAIL_SUFFIXES
  const title = step === 'phone' ? a.title : step === 'code' ? a.enterCode : a.chooseAccount
  useBodyScrollLock(true)

  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  useLayoutEffect(() => {
    const el = dialog.current!
    el.scrollTop = 0
    if (step === 'accounts') el.querySelector<HTMLButtonElement>('.phone-auth__account')?.focus()
    else el.querySelector('input')?.focus({ preventScroll: true })
  }, [step])

  function changeNumber() {
    if (busy) return
    setError('')
    setSelection(undefined)
    sms.setCode('')
    setStep('phone')
  }

  async function run(action: string, work: () => Promise<void>) {
    if (busy) return
    setPending(action)
    setError('')
    try {
      await work()
    } catch (e) {
      let message: string = action === 'send' ? a.sendFailed : a.verifyFailed
      if (e instanceof DOMException && (e.name === 'SecurityError' || e.name === 'QuotaExceededError')) {
        message = a.storageUnavailable
      } else if (e instanceof ApiError) {
        if (e.status === 429) message = a.errTooMany
        else if (e.status === 401 && action === 'verify') message = a.errCode
        else if (e.status < 500) message = e.message
      }
      setError(message)
      if (action === 'verify') {
        const field = dialog.current?.querySelector('input')
        field?.focus()
        field?.select()
      }
    } finally {
      setPending(null)
    }
  }

  function requestCode() {
    if (!phoneOk) {
      setError(a.phoneInvalid)
      phoneInput.current?.focus()
      return
    }
    if (!canStoreLogin()) {
      setError(a.storageUnavailable)
      return
    }
    void run('send', async () => {
      await sms.send()
      setStep('code')
    })
  }

  function verifyCode() {
    if (sms.code.length !== 6) return
    void run('verify', async () => {
      const result = emailMode
        ? await loginWithEmailCode(phone.trim(), sms.code)
        : await loginWithSmsCode(phone, sms.code)
      if (!dialog.current?.open) return
      if ('requiresAccountSelection' in result) {
        setSelection(result)
        sms.clear()
        setStep('accounts')
      } else {
        onVerified(result)
      }
    })
  }

  function chooseAccount(accountId?: string) {
    if (!selection) return
    void run(accountId ?? 'new', async () => {
      const result = accountId
        ? await selectLoginAccount(selection.ticket, accountId)
        : await createLoginAccount(selection.ticket)
      if (dialog.current?.open) onVerified(result)
    })
  }

  const phoneAction = sms.countdown > 0 ? a.resume : m.social.auth.sendCode
  const actionLabel = step === 'phone' ? phoneAction : a.continue
  const errorMessage = error ? (
    <p className="phone-auth__error" id="phone-auth-error" role="alert">
      <CircleAlert size={16} aria-hidden />{error}
    </p>
  ) : null

  return (
    <dialog
      ref={dialog}
      className="phone-auth"
      aria-labelledby="phone-auth-title"
      aria-describedby="phone-auth-description"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onCancel()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel()
      }}
    >
      <div className="phone-auth__panel">
        <button type="button" className="phone-auth__close" aria-label={a.cancel} disabled={busy} onClick={onCancel}>
          <X size={19} aria-hidden />
        </button>
        <button type="button" className="phone-auth__back" aria-label={m.nav.back} disabled={busy}
          onClick={step === 'phone' ? onCancel : changeNumber}>
          <ChevronLeft size={24} aria-hidden />
        </button>

        <div className="phone-auth__art" aria-hidden>
          <EgohexLogo size={64} />
        </div>
        <h2 id="phone-auth-title" aria-live="polite">{title}</h2>
        <div id="phone-auth-description" className="phone-auth__description">
          {step === 'phone' ? a.descPhone : (
            <>
              <span>{emailMode ? phone.trim() : `+86 ${formatMobile(phone)}`}</span>
              <button type="button" disabled={busy} onClick={changeNumber}>{a.changePhone}</button>
            </>
          )}
        </div>

        {step === 'accounts' && selection ? (
          <div className="phone-auth__accounts" aria-busy={busy}>
            {selection.accounts.map((account) => (
              <button
                key={account.id}
                type="button"
                className="phone-auth__account"
                disabled={busy}
                onClick={() => chooseAccount(account.id)}
              >
                {account.image ? <img src={account.image} alt="" /> : (
                  <span aria-hidden>{Array.from(account.displayName)[0] || 'E'}</span>
                )}
                <strong>{account.displayName}</strong>
                {pending === account.id ? <Loader2 className="auth-spinner" size={18} aria-hidden /> : <ChevronRight size={18} aria-hidden />}
              </button>
            ))}
            <button type="button" className="phone-auth__new" disabled={busy}
              onClick={() => chooseAccount()}>
              {pending === 'new' ? <Loader2 className="auth-spinner" size={18} aria-hidden /> : <Plus size={18} aria-hidden />}
              {a.newAccount}
            </button>
            {errorMessage}
          </div>
        ) : (
          <form noValidate onSubmit={(e) => {
            e.preventDefault()
            if (busy) return
            if (step === 'phone') requestCode()
            else verifyCode()
          }}>
            {step === 'phone' ? (
              <label className="phone-auth__field">
                <span>{a.phone}</span>
                <span className="phone-auth__control" data-invalid={!!error && !phoneOk}>
                  {!emailMode ? <span aria-hidden>+86</span> : null}
                  <input
                    ref={phoneInput}
                    name="identifier"
                    type="text"
                    inputMode={emailMode ? 'email' : 'numeric'}
                    autoComplete="username"
                    enterKeyHint="next"
                    placeholder={a.phonePlaceholder}
                    value={phone}
                    readOnly={busy}
                    onChange={(e) => {
                      const raw = e.target.value
                      const looksEmail = raw.includes('@') || /[a-zA-Z]/.test(raw)
                      setPhone(looksEmail ? raw.replace(/\s+/g, '') : mobileDigits(raw))
                      setError('')
                    }}
                    onBlur={() => {
                      if (phone && !phoneOk && !emailMode) setError(a.phoneInvalid)
                    }}
                    aria-invalid={!!error && !phoneOk}
                    aria-describedby={error ? 'phone-auth-error' : undefined}
                    aria-autocomplete="list"
                    aria-expanded={emailMode && atIndex >= 0}
                  />
                  {phoneOk && <Check size={18} aria-hidden />}
                </span>
                {emailMode && atIndex >= 0 && !EMAIL_SUFFIXES.includes(emailSuffix) ? (
                  <div className="phone-auth__suffix-menu" role="listbox" aria-label="邮箱后缀选项">
                    {suffixOptions.map((suffix) => (
                      <button
                        key={suffix}
                        type="button"
                        role="option"
                        aria-selected={false}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setPhone(`${phone.slice(0, atIndex + 1)}${suffix}`)
                          setError('')
                          phoneInput.current?.focus()
                        }}
                      >
                        @{suffix}
                      </button>
                    ))}
                  </div>
                ) : null}
              </label>
            ) : (
              <SmsCodeField
                value={sms.code}
                onChange={(value) => { sms.setCode(value); setError('') }}
                disabled={busy}
                invalid={error === a.errCode}
                errorId={error ? 'phone-auth-error' : undefined}
                countdown={sms.countdown}
                mockCode={sms.mockCode}
                onResend={requestCode}
              />
            )}
            {errorMessage}
            <button type="submit" className="phone-auth__primary" aria-busy={busy}
              disabled={busy || (step === 'code' && sms.code.length !== 6)}>
              {busy ? (
                <><Loader2 className="auth-spinner" size={18} aria-hidden />{pending === 'send' ? a.sending : a.verifying}</>
              ) : (
                <>{actionLabel}<ArrowRight size={18} aria-hidden /></>
              )}
            </button>
          </form>
        )}
      </div>
    </dialog>
  )
}
