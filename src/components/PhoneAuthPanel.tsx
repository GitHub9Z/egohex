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
type Channel = 'phone' | 'email'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const EMAIL_DOMAINS = ['qq.com', '163.com', '126.com', 'gmail.com', 'outlook.com', 'foxmail.com', 'icloud.com', 'hotmail.com', 'sina.com']

/** 输入本地部分后补全常见域名；域名已完整或没有匹配时不打扰 */
function emailSuggestions(value: string): string[] {
  const at = value.indexOf('@')
  const local = at >= 0 ? value.slice(0, at) : value
  if (!local || value.indexOf('@', at + 1) > at) return []
  const domain = at >= 0 ? value.slice(at + 1).toLowerCase() : ''
  if (EMAIL_DOMAINS.includes(domain)) return []
  return EMAIL_DOMAINS.filter((d) => d.startsWith(domain)).slice(0, 5).map((d) => `${local}@${d}`)
}

export function PhoneAuthPanel({ onCancel, onVerified }: Props) {
  const { m } = useLocale()
  const a = m.auth
  const dialog = useRef<HTMLDialogElement>(null)
  const phoneInput = useRef<HTMLInputElement>(null)
  /** 中文输入法组字期间不改写 value，避免受控输入重复插入 */
  const composingRef = useRef(false)
  const [step, setStep] = useState<Step>('phone')
  const [channel, setChannel] = useState<Channel>('phone')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [suggestOpen, setSuggestOpen] = useState(false)
  const [activeSuggestion, setActiveSuggestion] = useState(-1)
  const [selection, setSelection] = useState<AccountSelectionResult>()
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState('')
  const emailMode = channel === 'email'
  const identifier = emailMode ? email.trim() : phone
  const sms = useSmsCode(identifier, channel)
  const busy = pending !== null
  const phoneOk = emailMode ? EMAIL_RE.test(identifier) : isMainlandMobile(phone)
  const invalidMessage = emailMode ? a.emailInvalid : a.phoneInvalid
  const suggestions = emailMode && suggestOpen ? emailSuggestions(email) : []
  const title = step === 'phone' ? a.title : step === 'code' ? a.enterCode : a.chooseAccount
  useBodyScrollLock(true)

  function switchChannel(next: Channel) {
    if (busy || next === channel) return
    setChannel(next)
    setError('')
    setSuggestOpen(false)
    requestAnimationFrame(() => phoneInput.current?.focus())
  }

  function pickSuggestion(value: string) {
    setEmail(value)
    setSuggestOpen(false)
    setActiveSuggestion(-1)
    setError('')
    phoneInput.current?.focus()
  }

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
        else if (e.status < 500 || e.status === 503) message = e.message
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
      setError(invalidMessage)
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
        ? await loginWithEmailCode(identifier, sms.code)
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
              {step === 'code' ? `${a.codeSentTo} ` : null}
              <span>{emailMode ? identifier : `+86 ${formatMobile(phone)}`}</span>
              <button type="button" disabled={busy} onClick={changeNumber}>
                {emailMode ? a.changeEmail : a.changePhone}
              </button>
            </>
          )}
        </div>

        {step === 'phone' ? (
          <div className="phone-auth__channels" role="group" aria-label={a.channelLabel}>
            {(['phone', 'email'] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={channel === item}
                disabled={busy}
                onClick={() => switchChannel(item)}
              >
                {item === 'phone' ? a.channelPhone : a.channelEmail}
              </button>
            ))}
          </div>
        ) : null}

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
              <div className="phone-auth__field">
                <label htmlFor="phone-auth-identifier">{emailMode ? a.email : a.phone}</label>
                <span className="phone-auth__control" data-invalid={!!error && !phoneOk}>
                  {!emailMode ? <span aria-hidden>+86</span> : null}
                  <input
                    ref={phoneInput}
                    key={channel}
                    id="phone-auth-identifier"
                    name={emailMode ? 'email' : 'tel'}
                    type={emailMode ? 'email' : 'tel'}
                    inputMode={emailMode ? 'email' : 'numeric'}
                    autoComplete={emailMode ? 'email' : 'tel-national'}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="send"
                    placeholder={emailMode ? a.emailPlaceholder : a.phonePlaceholder}
                    value={emailMode ? email : phone}
                    readOnly={busy}
                    role={emailMode ? 'combobox' : undefined}
                    aria-autocomplete={emailMode ? 'list' : undefined}
                    aria-expanded={emailMode ? suggestions.length > 0 : undefined}
                    aria-controls={emailMode ? 'phone-auth-suggestions' : undefined}
                    aria-activedescendant={activeSuggestion >= 0 && suggestions[activeSuggestion] ? `phone-auth-suggestion-${activeSuggestion}` : undefined}
                    onCompositionStart={() => {
                      composingRef.current = true
                    }}
                    onCompositionEnd={(e) => {
                      composingRef.current = false
                      if (!emailMode) return
                      const next = e.currentTarget.value.replace(/\s+/g, '')
                      setEmail(next)
                      setSuggestOpen(true)
                      setActiveSuggestion(-1)
                      setError('')
                    }}
                    onChange={(e) => {
                      if (emailMode) {
                        // 组字中只同步原文；结束后再去空格，避免 IME 与受控 value 打架导致重复
                        const raw = e.target.value
                        setEmail(composingRef.current ? raw : raw.replace(/\s+/g, ''))
                        if (!composingRef.current) {
                          setSuggestOpen(true)
                          setActiveSuggestion(-1)
                        }
                      } else {
                        setPhone(mobileDigits(e.target.value))
                      }
                      setError('')
                    }}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return
                      if (!suggestions.length) return
                      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                        e.preventDefault()
                        const delta = e.key === 'ArrowDown' ? 1 : -1
                        setActiveSuggestion((i) => (i + delta + suggestions.length) % suggestions.length)
                      } else if ((e.key === 'Enter' || e.key === 'Tab') && activeSuggestion >= 0) {
                        e.preventDefault()
                        pickSuggestion(suggestions[activeSuggestion]!)
                      } else if (e.key === 'Escape') {
                        e.preventDefault()
                        e.stopPropagation()
                        setSuggestOpen(false)
                      }
                    }}
                    onBlur={() => {
                      // 等 pointer 选建议先跑完，再关下拉（避免 mousedown 选中前 blur 卸掉列表）
                      window.setTimeout(() => {
                        if (document.activeElement === phoneInput.current) return
                        setSuggestOpen(false)
                        const id = emailMode ? email.trim() : phone
                        const ok = emailMode ? EMAIL_RE.test(id) : isMainlandMobile(phone)
                        if (id && !ok) setError(emailMode ? a.emailInvalid : a.phoneInvalid)
                      }, 0)
                    }}
                    aria-invalid={!!error && !phoneOk}
                    aria-describedby={error ? 'phone-auth-error' : undefined}
                  />
                  {phoneOk && <Check size={18} aria-hidden />}
                </span>
                {suggestions.length ? (
                  <ul className="phone-auth__suggestions" id="phone-auth-suggestions" role="listbox" aria-label={a.emailSuggestions}>
                    {suggestions.map((item, i) => (
                      <li
                        key={item}
                        id={`phone-auth-suggestion-${i}`}
                        role="option"
                        aria-selected={i === activeSuggestion}
                        onMouseDown={(e) => {
                          // 用 mousedown 选中并挡住 blur；pointerdown+click 在部分浏览器会点不中
                          e.preventDefault()
                          pickSuggestion(item)
                        }}
                      >
                        {item.slice(0, item.indexOf('@'))}<b>{item.slice(item.indexOf('@'))}</b>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : (
              <SmsCodeField
                value={sms.code}
                onChange={(value) => { sms.setCode(value); setError('') }}
                disabled={busy}
                invalid={error === a.errCode}
                errorId={error ? 'phone-auth-error' : undefined}
                countdown={sms.countdown}
                mockCode={sms.mockCode}
                label={emailMode ? a.emailCode : undefined}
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
