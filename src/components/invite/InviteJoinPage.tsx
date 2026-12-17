'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { fetchInviteMeta } from '@/api/invite'
import { acceptInvite } from '@/api/network'
import { fetchUserCardRemote } from '@/api/profileCard'
import { ApiError } from '@/api/http'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { AppBrand } from '@/components/AppBrand'
import { Skeleton, SkeletonLines } from '@/components/ui/Skeleton'
import { ProfileAgentGuide } from '@/components/profile/ProfileAgentGuide'
import { syncTagMeta } from '@/lib/tagMeta'
import { defaultAvatarForUser, defaultValuePanelStyleForUser, saveUserCardAsync } from '@/lib/userCard'
import { emptyGuideDraft, inviteExampleProfile, type ProfileGuideDraft } from '@/lib/profileGuideSteps'
import { regionFilled } from '@/lib/userRegion'
import { EMPTY_PROFILE_EXTRAS } from '@/types/profileExtras'
import type { PhoneAuthResult } from '@/types/auth'
import type { UserCard } from '@/types/userCard'
import './InviteJoinPage.css'

function inviteCardIncomplete(card: UserCard): boolean {
  return (
    !card.displayName?.trim() ||
    !card.role?.trim() ||
    (card.bio?.trim().length ?? 0) < 8 ||
    !regionFilled({ country: card.country, province: card.province, location: card.location })
  )
}

function draftFromCard(card: UserCard, locale: 'zh' | 'en'): ProfileGuideDraft {
  const example = inviteExampleProfile(locale)
  return {
    ...emptyGuideDraft(),
    displayName: card.displayName?.trim() || '',
    role: card.role?.trim() || example.role,
    bio: card.bio?.trim() || example.bio,
    tagGroups: card.tagGroups ?? emptyGuideDraft().tagGroups,
    country: card.country?.trim() || '中国',
    province: card.province?.trim() || '',
    location: card.location?.trim() || '',
    scene: card.scene?.trim() || '',
  }
}

type InviteJoinPageProps = {
  token: string
}

/**
 * 先确认身份，再决定要不要填名片：
 * 老用户登录后直接加好友，不会再走一遍引导覆盖已有名片。
 * 已登录用户跳过短信，直接接受或补名片。
 */
type Step = 'welcome' | 'guide' | 'done'

type AcceptState =
  | { kind: 'idle' }
  | { kind: 'ok'; alreadyFriends: boolean }
  | { kind: 'self' }
  | { kind: 'error'; message: string }

export function InviteJoinPage({ token }: InviteJoinPageProps) {
  const { requestSignIn, updateProfile, user, loading: authLoading } = useAuth()
  const { m, locale } = useLocale()
  const si = m.social.invite
  const [loading, setLoading] = useState(true)
  const [inviterName, setInviterName] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [step, setStep] = useState<Step>('welcome')
  const [draft, setDraft] = useState<ProfileGuideDraft>(() => ({
    ...emptyGuideDraft(),
    ...inviteExampleProfile(locale === 'en' ? 'en' : 'zh'),
  }))
  const [session, setSession] = useState<PhoneAuthResult | null>(null)
  const [accept, setAccept] = useState<AcceptState>({ kind: 'idle' })
  const [busy, setBusy] = useState(false)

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

  /** 资料不完整则走引导（预填示例）；完整名片才直接接受。拉取失败不覆盖已有资料。 */
  const continueWithSession = useCallback(async (result: PhoneAuthResult) => {
    setSession(result)
    setBusy(true)
    setAccept({ kind: 'idle' })
    const loc = locale === 'en' ? 'en' : 'zh'
    try {
      if (result.isNewUser) {
        setDraft({
          ...emptyGuideDraft(),
          ...inviteExampleProfile(loc),
          displayName: result.user.displayName || '',
        })
        setStep('guide')
        return
      }
      let existingCard: UserCard | null = null
      try {
        existingCard = await fetchUserCardRemote()
      } catch {
        await runAccept()
        return
      }
      if (!existingCard || inviteCardIncomplete(existingCard)) {
        setDraft(
          existingCard
            ? draftFromCard(existingCard, loc)
            : {
                ...emptyGuideDraft(),
                ...inviteExampleProfile(loc),
                displayName: result.user.displayName || '',
              },
        )
        setStep('guide')
        return
      }
      await runAccept()
    } finally {
      setBusy(false)
    }
  }, [runAccept, locale])

  const handleWelcomeContinue = () => {
    if (busy) return
    if (user) {
      void continueWithSession({
        user,
        token: '',
        expiresAt: '',
        isNewUser: false,
      })
      return
    }
    requestSignIn({ onSuccess: (result) => { void continueWithSession(result) } })
  }

  const handleGuideComplete = useCallback(
    async (guide: ProfileGuideDraft) => {
      if (!session) return
      const userId = session.user.id
      const displayName = guide.displayName.trim().slice(0, 24) || session.user.displayName
      const role = guide.role.trim().slice(0, 48)
      const card: UserCard = {
        userId,
        displayName,
        role,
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

  if (loading || authLoading) {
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
        <Link href="/app" className="invite-join__ghost" style={{ marginTop: '1rem' }}>
          EgoHex
        </Link>
      </main>
    )
  }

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
                <p className="invite-join__lead">
                  {user ? m.invite.welcomeLeadSignedIn : m.invite.welcomeLead}
                </p>
                <button
                  type="button"
                  className="invite-join__primary"
                  disabled={busy}
                  aria-busy={busy}
                  onClick={handleWelcomeContinue}
                >
                  {busy && <Loader2 className="auth-spinner" size={16} aria-hidden />}
                  {user ? m.invite.welcomeCtaSignedIn : m.invite.welcomeCta}
                </button>
              </>
            ) : null}

            {step === 'guide' ? (
              <ProfileAgentGuide
                key={`${draft.displayName}|${draft.role}|${draft.bio.slice(0, 24)}`}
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
                      {accept.message}
                    </p>
                    <button type="button" className="invite-join__ghost" disabled={busy} onClick={() => void runAccept()}>
                      {si.retry}
                    </button>
                  </>
                ) : null}
                <Link
                  href="/app"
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
