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
import { TagPresetPicker } from '@/components/TagPresetPicker'
import { defaultTagGroups, type UserTagGroups } from '@/data/presetTags'
import { defaultAvatarForUser } from '@/lib/userCard'
import { saveUserCardAsync } from '@/lib/userCard'
import type { UserCard } from '@/types/userCard'
import './InviteJoinPage.css'

const FORM_STEPS = 5

type InviteJoinPageProps = {
  token: string
}

type Draft = {
  displayName: string
  role: string
  bio: string
  tagGroups: UserTagGroups
  location: string
  scene: string
}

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
    tagGroups: defaultTagGroups(),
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
    if (step === 1) return draft.displayName.trim().length >= 1 && draft.role.trim().length >= 1
    if (step === 2) return true
    if (step === 3) return draft.bio.trim().length >= 4
    if (step === 4) return draft.location.trim().length >= 1
    if (step === 5) return phone.replace(/\D/g, '').length === 11 && password.trim().length >= 6
    return true
  }, [step, draft, phone, password])

  const goNext = useCallback(async () => {
    setError(null)
    if (step === 4) {
      setBusy(true)
      try {
        const mode = await fetchPhoneAuthMode(phone)
        setAuthMode(mode)
        setStep(5)
      } catch (e) {
        setError(e instanceof Error ? e.message : m.auth.sendFailed)
      } finally {
        setBusy(false)
      }
      return
    }
  setStep((s) => Math.min(6, s + 1))
  }, [step, phone, m.auth.sendFailed])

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
        location: draft.location.trim().slice(0, 32),
        scene: draft.scene.trim().slice(0, 80),
        image: defaultAvatarForUser(result.user.id, draft.displayName),
        updatedAt: new Date().toISOString(),
      }
      await saveUserCardAsync(card)
      try {
        await acceptInvite(token)
      } catch {
        /* 名片已保存；人脉边失败不阻断注册完成 */
      }
      setStep(6)
    } catch (e) {
      setError(e instanceof Error ? e.message : m.auth.verifyFailed)
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <main className="invite-join">
        <p className="invite-join__invalid">{m.invite.loading}</p>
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
      <div className="invite-join__shell">
        <AppBrand />
        {step > 0 && step < 6 ? (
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
              <>
                <p className="invite-join__kicker">{m.invite.stepProgress(1, FORM_STEPS)}</p>
                <h1 className="invite-join__title">{m.invite.nameTitle}</h1>
                <p className="invite-join__lead">{m.invite.nameHint}</p>
                <label className="invite-join__field">
                  <input
                    value={draft.displayName}
                    onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                    placeholder={m.invite.namePlaceholder}
                    maxLength={24}
                    autoFocus
                  />
                </label>
                <label className="invite-join__field">
                  <input
                    value={draft.role}
                    onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                    placeholder={m.invite.rolePlaceholder}
                    maxLength={48}
                  />
                </label>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <p className="invite-join__kicker">{m.invite.stepProgress(2, FORM_STEPS)}</p>
                <h1 className="invite-join__title">{m.invite.tagsTitle}</h1>
                <p className="invite-join__lead">{m.invite.tagsHint}</p>
                <TagPresetPicker
                  value={draft.tagGroups}
                  onChange={(tagGroups) => setDraft({ ...draft, tagGroups })}
                />
              </>
            ) : null}

            {step === 3 ? (
              <>
                <p className="invite-join__kicker">{m.invite.stepProgress(3, FORM_STEPS)}</p>
                <h1 className="invite-join__title">{m.invite.storyTitle}</h1>
                <p className="invite-join__lead">{m.invite.storyHint}</p>
                <div className="invite-join__chips">
                  {m.invite.prompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className="invite-join__chip"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          bio: d.bio ? `${d.bio}\n${p}` : p,
                        }))
                      }
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <label className="invite-join__field">
                  <textarea
                    value={draft.bio}
                    onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                    placeholder={m.invite.storyPlaceholder}
                    maxLength={280}
                  />
                </label>
              </>
            ) : null}

            {step === 4 ? (
              <>
                <p className="invite-join__kicker">{m.invite.stepProgress(4, FORM_STEPS)}</p>
                <h1 className="invite-join__title">{m.invite.sceneTitle}</h1>
                <label className="invite-join__field">
                  <input
                    value={draft.location}
                    onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                    placeholder={m.invite.scenePlaceholder}
                    maxLength={32}
                  />
                </label>
                <label className="invite-join__field">
                  <input
                    value={draft.scene}
                    onChange={(e) => setDraft({ ...draft, scene: e.target.value })}
                    placeholder={m.invite.sceneContextPlaceholder}
                    maxLength={80}
                  />
                </label>
              </>
            ) : null}

            {step === 5 ? (
              <>
                <p className="invite-join__kicker">{m.invite.stepProgress(5, FORM_STEPS)}</p>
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

            {step === 6 ? (
              <>
                <h1 className="invite-join__title">{m.invite.doneTitle}</h1>
                <p className="invite-join__lead">{m.invite.doneLead}</p>
                <Link href="/" className="invite-join__primary" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>
                  {m.invite.doneCta}
                </Link>
              </>
            ) : null}

            {error ? (
              <p className="invite-join__error" role="alert">
                {error}
              </p>
            ) : null}

            {step >= 1 && step <= 5 ? (
              <div className="invite-join__actions">
                <button
                  type="button"
                  className="invite-join__primary"
                  disabled={!canNext || busy}
                  onClick={() => {
                    if (step === 5) void finishAccount()
                    else if (step === 4) void goNext()
                    else setStep((s) => s + 1)
                  }}
                >
                  {busy
                    ? m.auth.working
                    : step === 5
                      ? authMode === 'register'
                        ? m.auth.submitRegister
                        : m.auth.submitLogin
                      : m.auth.next}
                </button>
                {step > 1 ? (
                  <button type="button" className="invite-join__ghost" onClick={() => setStep((s) => s - 1)}>
                    {m.auth.back}
                  </button>
                ) : null}
              </div>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </main>
  )
}