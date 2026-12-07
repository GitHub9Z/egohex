'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { fetchInviteMeta } from '@/api/invite'
import { acceptInvite } from '@/api/network'
import { fetchPhoneAuthMode, isCodeRequiredError, loginWithPhonePassword } from '@/api/auth'
import { fetchUserCardRemote } from '@/api/profileCard'
import { ApiError } from '@/api/http'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { AppBrand } from '@/components/AppBrand'
import { SmsCodeField } from '@/components/SmsCodeField'
import { Skeleton, SkeletonLines } from '@/components/ui/Skeleton'
import { ProfileAgentGuide } from '@/components/profile/ProfileAgentGuide'
import { syncTagMeta } from '@/lib/tagMeta'
import { defaultAvatarForUser, defaultValuePanelStyleForUser, saveUserCardAsync } from '@/lib/userCard'
import { emptyGuideDraft, type ProfileGuideDraft } from '@/lib/profileGuideSteps'
import { EMPTY_PROFILE_EXTRAS } from '@/types/profileExtras'
import type { PhoneAuthResult } from '@/types/auth'
import type { UserCard } from '@/types/userCard'
import './InviteJoinPage.css'

type InviteJoinPageProps = {
  token: string
}

/**
 * 先确认身份，再决定要不要填名片：
 * 老用户登录后直接加好友，不会再走一遍引导覆盖已有名片。
 */
type Step = 'welcome' | 'phone' | 'credentials' | 'guide' | 'done'

type AcceptState =
  | { kind: 'idle' }
  | { kind: 'ok'; alreadyFriends: boolean }
  | { kind: 'self' }
  | { kind: 'error'; message: string }

export function InviteJoinPage({ token }: InviteJoinPageProps) {
  const { login, updateProfile } = useAuth()
  const { m } = useLocale()
  const si = m.social.invite
  const [loading, setLoading] = useState(true)
  const [inviterName, setInviterName] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [step, setStep] = useState<Step>('welcome')
  const [draft, setDraft] = useState<ProfileGuideDraft>(emptyGuideDraft)
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register')
  const [session, setSession] = useState<PhoneAuthResult | null>(null)
  const [accept, setAccept] = useState<AcceptState>({ kind: 'idle' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void fetchInviteMeta(token)
      .then((meta) => {
        if (!active) return
        setInviterName(meta.inviterName)
        setLoading(false)
      })
      .catch(() => {
        if (!active) return
        setInvalid(true)
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [token])

  const runAccept = useCallback(async () => {
    setBusy(true)
    try {
      const res = await acceptInvite(token)
      setAccept({ kind: 'ok', alreadyFriends: res.alreadyFriends })
    } catch (e) {
      if (e instanceof ApiError && e.data.selfInvite) setAccept({ kind: 'self' })
      else setAccept({ kind: 'error', message: e instanceof Error ? e.message : si.acceptFailed })
    } finally {
      setBusy(false)
      setStep('done')
    }
  }, [token, si.acceptFailed])

  const submitPhone = async () => {
    setError(null)
    setBusy(true)
    try {
      setAuthMode(await fetchPhoneAuthMode(phone))
      setStep('credentials')
    } catch (e) {
      setError(e instanceof Error ? e.message : m.auth.sendFailed)
    } finally {
      setBusy(false)
    }
  }

  const submitCredentials = async () => {
    setError(null)
    setBusy(true)
    try {
      const result = await loginWithPhonePassword(phone, password, undefined, authMode === 'register' ? code : undefined)
      login(result)
      setSession(result)
      // 新号，或老号但从没建过名片，才需要走引导
      const existingCard = result.isNewUser ? null : await fetchUserCardRemote().catch(() => null)
      if (result.isNewUser || !existingCard) {
        setDraft((d) => ({ ...d, displayName: d.displayName || result.user.displayName }))
        setStep('guide')
        setBusy(false)
        return
      }
      setBusy(false)
      await runAccept()
    } catch (e) {
      if (isCodeRequiredError(e)) setAuthMode('register')
      setError(e instanceof Error ? e.message : m.auth.verifyFailed)
      setBusy(false)
    }
  }

  const handleGuideComplete = useCallback(
    async (guide: ProfileGuideDraft) => {
      if (!session) return
      const userId = session.user.id
      const displayName = guide.displayName.trim().slice(0, 24) || session.user.displayName
      const card: UserCard = {
        userId,
        displayName,
        role: guide.role.trim().slice(0, 48),
        bio: guide.bio.trim().slice(0, 280),
        tagGroups: guide.tagGroups,
        tagMeta: syncTagMeta(guide.tagGroups),
        country: guide.country.trim().slice(0, 32),
        province: guide.province.trim().slice(0, 32),
        location: guide.location.trim().slice(0, 32),
        scene: guide.scene.trim().slice(0, 80),
        image: defaultAvatarForUser(userId, displayName),
        valuePanelStyle: defaultValuePanelStyleForUser(userId),
        extras: { ...EMPTY_PROFILE_EXTRAS },
        updatedAt: new Date().toISOString(),
      }
      await saveUserCardAsync(card)
      updateProfile({ displayName })
      await runAccept()
    },
    [session, updateProfile, runAccept],
  )

  if (loading) {
    return (
      <main className="invite-join" aria-busy="true" aria-label={m.invite.loading}>
        <div className="invite-join__shell invite-join__shell--loading">
          <Skeleton className="invite-join__skel-brand" />
          <SkeletonLines lines={3} />
          <Skeleton className="invite-join__skel-cta" />
        </div>
      </main>
    )
  }

  if (invalid) {
    return (
      <main className="invite-join invite-join__invalid">
        <AppBrand />
        <p style={{ marginTop: '1.5rem' }}>{m.invite.invalid}</p>
        <Link href="/" className="invite-join__ghost" style={{ marginTop: '1rem' }}>
          EgoHex
        </Link>
      </main>
    )
  }

  const phoneOk = phone.replace(/\D/g, '').length === 11
  const credsOk = password.trim().length >= 6 && (authMode === 'login' || code.length === 6)

  return (
    <main className="invite-join">
      <div className="invite-join__shell invite-join__shell--wide">
        <AppBrand />
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {step === 'welcome' ? (
              <>
                <h1 className="invite-join__title">{m.invite.welcomeTitle(inviterName)}</h1>
                <p className="invite-join__lead">{m.invite.welcomeLead}</p>
                <button type="button" className="invite-join__primary" onClick={() => setStep('phone')}>
                  {m.invite.welcomeCta}
                </button>
              </>
            ) : null}

            {step === 'phone' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (phoneOk && !busy) void submitPhone()
                }}
              >
                <h1 className="invite-join__title">{si.phoneTitle}</h1>
                <p className="invite-join__lead">{si.phoneLead}</p>
                <label className="invite-join__field">
                  <span>{m.auth.phone}</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={m.auth.phonePlaceholder}
                    maxLength={13}
                    autoFocus
                  />
                </label>
                {error ? <p className="invite-join__error" role="alert">{error}</p> : null}
                <div className="invite-join__actions">
                  <button type="submit" className="invite-join__primary" disabled={!phoneOk || busy} aria-busy={busy}>
                    {busy ? (
                      <>
                        <Loader2 className="auth-spinner" size={16} aria-hidden />
                        <span className="sr-only">{m.auth.checking}</span>
                      </>
                    ) : (
                      m.auth.next
                    )}
                  </button>
                </div>
              </form>
            ) : null}

            {step === 'credentials' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (credsOk && !busy) void submitCredentials()
                }}
              >
                <h1 className="invite-join__title">
                  {authMode === 'register' ? m.invite.accountTitle : m.auth.titleLogin}
                </h1>
                <p className="invite-join__lead">
                  {authMode === 'register' ? m.social.auth.descRegisterVerify : m.auth.descLogin}
                </p>
                <label className="invite-join__field">
                  <span>{m.auth.password}</span>
                  <input
                    type="password"
                    autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={m.auth.passwordPlaceholder}
                    maxLength={72}
                    autoFocus
                  />
                </label>
                {authMode === 'register' ? (
                  <SmsCodeField phone={phone} value={code} onChange={setCode} fieldClassName="invite-join__field" disabled={busy} />
                ) : null}
                {error ? <p className="invite-join__error" role="alert">{error}</p> : null}
                <div className="invite-join__actions">
                  <button type="submit" className="invite-join__primary" disabled={!credsOk || busy} aria-busy={busy}>
                    {busy ? (
                      <>
                        <Loader2 className="auth-spinner" size={16} aria-hidden />
                        <span className="sr-only">{m.auth.submitting}</span>
                      </>
                    ) : authMode === 'register' ? (
                      m.auth.submitRegister
                    ) : (
                      m.auth.submitLogin
                    )}
                  </button>
                  <button type="button" className="invite-join__ghost" onClick={() => setStep('phone')} disabled={busy}>
                    {m.auth.back}
                  </button>
                </div>
              </form>
            ) : null}

            {step === 'guide' ? (
              <ProfileAgentGuide
                variant="invite"
                inviterName={inviterName}
                initialDraft={draft}
                onComplete={handleGuideComplete}
              />
            ) : null}

            {step === 'done' ? (
              <>
                {accept.kind === 'ok' ? (
                  <>
                    <h1 className="invite-join__title">{m.invite.doneTitle}</h1>
                    <p className="invite-join__lead">
                      {accept.alreadyFriends ? si.alreadyFriends(inviterName) : si.connected(inviterName)}
                    </p>
                  </>
                ) : accept.kind === 'self' ? (
                  <p className="invite-join__lead">{si.selfInvite}</p>
                ) : accept.kind === 'error' ? (
                  <>
                    <p className="invite-join__error" role="alert">
                      {si.acceptFailed}：{accept.message}
                    </p>
                    <button type="button" className="invite-join__ghost" disabled={busy} onClick={() => void runAccept()}>
                      {si.retry}
                    </button>
                  </>
                ) : null}
                <Link
                  href="/"
                  className="invite-join__primary"
                  style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: '1rem' }}
                >
                  {m.invite.doneCta}
                </Link>
              </>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </main>
  )
}
