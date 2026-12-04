'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { fetchInviteMeta } from '@/api/invite'
import { acceptInvite } from '@/api/network'
import { fetchPhoneAuthMode, loginWithPhonePassword } from '@/api/auth'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { AppBrand } from '@/components/AppBrand'
import { Skeleton, SkeletonLines } from '@/components/ui/Skeleton'
import { ProfileAgentGuide } from '@/components/profile/ProfileAgentGuide'
import { defaultTagGroups } from '@/data/presetTags'
import { syncTagMeta } from '@/lib/tagMeta'
import { defaultAvatarForUser, defaultValuePanelStyleForUser, saveUserCardAsync } from '@/lib/userCard'
import type { ProfileGuideDraft } from '@/lib/profileGuideSteps'
import type { UserCard } from '@/types/userCard'
import './InviteJoinPage.css'

const FORM_STEPS = 2

type InviteJoinPageProps = {
  token: string
}

type Draft = ProfileGuideDraft

export function InviteJoinPage({ token }: InviteJoinPageProps) {
  const { login } = useAuth()
  const { m } = useLocale()
  const [loading, setLoading] = useState(true)
  const [inviterName, setInviterName] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<Draft>({
    displayName: '',
    role: '',
    bio: '',
    helpOffer: '',
    currentFocus: '',
    meetIntent: '',
    hangout: '',
    tagGroups: defaultTagGroups(),
    country: '',
    province: '',
    location: '',
    scene: '',
  })
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register')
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

  const progressIndex = step >= 1 && step <= FORM_STEPS ? step : 0

  const canNext = useMemo(() => {
    if (step === 2) return phone.replace(/\D/g, '').length === 11 && password.trim().length >= 6
    return true
  }, [step, phone, password])

  useEffect(() => {
    if (step !== 2) return
    setError(null)
    void fetchPhoneAuthMode(phone)
      .then(setAuthMode)
      .catch((e) => setError(e instanceof Error ? e.message : m.auth.sendFailed))
  }, [step, phone, m.auth.sendFailed])

  const handleGuideComplete = useCallback((guide: ProfileGuideDraft) => {
    setDraft(guide)
    setStep(2)
  }, [])

  const finishAccount = async () => {
    setError(null)
    setBusy(true)
    try {
      const result = await loginWithPhonePassword(phone, password, draft.displayName.trim())
      login(result)
      const card: UserCard = {
        userId: result.user.id,
        displayName: draft.displayName.trim().slice(0, 24),
        role: draft.role.trim().slice(0, 48),
        bio: draft.bio.trim().slice(0, 280),
        tagGroups: draft.tagGroups,
        tagMeta: syncTagMeta(draft.tagGroups),
        country: draft.country.trim().slice(0, 32),
        province: draft.province.trim().slice(0, 32),
        location: draft.location.trim().slice(0, 32),
        scene: draft.scene.trim().slice(0, 80),
        image: defaultAvatarForUser(result.user.id, draft.displayName),
        valuePanelStyle: defaultValuePanelStyleForUser(result.user.id),
        updatedAt: new Date().toISOString(),
      }
      await saveUserCardAsync(card)
      try {
        await acceptInvite(token)
      } catch {
        /* 名片已保存；人脉边失败不阻断注册完成 */
      }
      setStep(3)
    } catch (e) {
      setError(e instanceof Error ? e.message : m.auth.verifyFailed)
    } finally {
      setBusy(false)
    }
  }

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

  return (
    <main className="invite-join">
      <div className="invite-join__shell invite-join__shell--wide">
        <AppBrand />
        {step > 0 && step <= FORM_STEPS ? (
          <motion.div
            className="invite-join__progress"
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            {Array.from({ length: FORM_STEPS }, (_, i) => (
              <span
                key={i}
                className={`invite-join__dot${i + 1 <= progressIndex ? ' is-active' : ''}`}
              />
            ))}
          </motion.div>
        ) : null}

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {step === 0 ? (
              <>
                <div className="invite-join__spark" aria-hidden>
                  ✦
                </div>
                <p className="invite-join__kicker">EgoHex</p>
                <h1 className="invite-join__title">{m.invite.welcomeTitle(inviterName)}</h1>
                <p className="invite-join__lead">{m.invite.welcomeLead}</p>
                <button type="button" className="invite-join__primary" onClick={() => setStep(1)}>
                  {m.invite.welcomeCta}
                </button>
              </>
            ) : null}

            {step === 1 ? (
              <ProfileAgentGuide
                variant="invite"
                inviterName={inviterName}
                initialDraft={draft}
                onComplete={handleGuideComplete}
              />
            ) : null}

            {step === 2 ? (
              <>
                <p className="invite-join__kicker">{m.invite.stepProgress(2, FORM_STEPS)}</p>
                <h1 className="invite-join__title">{m.invite.accountTitle}</h1>
                <p className="invite-join__lead">
                  {authMode === 'register' ? m.invite.accountHint : m.auth.descLogin}
                </p>
                <label className="invite-join__field">
                  <span>{m.auth.phone}</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={m.auth.phonePlaceholder}
                    maxLength={13}
                  />
                </label>
                <label className="invite-join__field">
                  <span>{m.auth.password}</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={m.auth.passwordPlaceholder}
                    maxLength={72}
                  />
                </label>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <h1 className="invite-join__title">{m.invite.doneTitle}</h1>
                <p className="invite-join__lead">{m.invite.doneLead}</p>
                <Link
                  href="/"
                  className="invite-join__primary"
                  style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}
                >
                  {m.invite.doneCta}
                </Link>
              </>
            ) : null}

            {error ? (
              <p className="invite-join__error" role="alert">
                {error}
              </p>
            ) : null}

            {step === 2 ? (
              <div className="invite-join__actions">
                <button
                  type="button"
                  className="invite-join__primary"
                  disabled={!canNext || busy}
                  onClick={() => void finishAccount()}
                >
                  {busy
                    ? m.auth.working
                    : authMode === 'register'
                      ? m.auth.submitRegister
                      : m.auth.submitLogin}
                </button>
                <button type="button" className="invite-join__ghost" onClick={() => setStep(1)}>
                  {m.auth.back}
                </button>
              </div>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </main>
  )
}