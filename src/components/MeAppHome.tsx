'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  BookOpen,
  Clock3,
  ChevronRight,
  CreditCard,
  ArrowLeftRight,
  LogOut,
  Orbit,
  Settings,
  Share2,
  UserPlus,
  Zap,
} from 'lucide-react'
import { fetchMyProfileSummary } from '@/api/social'
import { AvatarImage } from '@/components/AvatarImage'
import { FollowListSheet } from '@/components/social/FollowListSheet'
import { InfluenceSheet } from '@/components/social/InfluenceSheet'
import { useIndustryAtlas } from '@/hooks/useIndustryAtlas'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { bioFirstLine } from '@/lib/bioDisplay'
import { formatCount, formatNumber } from '@/lib/socialFormat'
import type { MyProfileSummary } from '@/types/profileView'
import type { UserCardView } from '@/types/userCard'
import './MeAppHome.css'

type MeAppHomeProps = {
  view: UserCardView
  avatarSrc: string
  incomplete?: boolean
  avatarBusy?: boolean
  onChangeAvatar: () => void
  onInvite: () => void
  onShare: () => void
}

type RowProps = {
  href: string
  icon: ReactNode
  label: ReactNode
  hint?: string
}

function MeRow({ href, icon, label, hint }: RowProps) {
  return (
    <Link href={href} className="me-app-home__row">
      <span className="me-app-home__row-icon" aria-hidden>
        {icon}
      </span>
      <span className="me-app-home__row-label">{label}</span>
      {hint ? <span className="me-app-home__hint">{hint}</span> : null}
      <ChevronRight className="me-app-home__chevron" size={18} strokeWidth={1.75} aria-hidden />
    </Link>
  )
}

function AtlasLink({ userId }: { userId: string }) {
  const { m: { atlas: t } } = useLocale()
  const { data } = useIndustryAtlas(userId, true)
  const hint = data && (data.fresh.length
    ? t.newPins(data.fresh.length)
    : data.unlocked.length ? `${data.unlocked.length} / ${data.total}` : t.first)
  return <MeRow href="/me/atlas" icon={<BookOpen size={22} strokeWidth={1.5} />} label={t.title} hint={hint ?? undefined} />
}

function MeStats({ userId }: { userId: string }) {
  const { m, locale } = useLocale()
  const labels = m.social.profile
  const [summary, setSummary] = useState<MyProfileSummary | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [sheet, setSheet] = useState<'influence' | 'following' | 'followers' | null>(null)

  useEffect(() => {
    let latest = 0
    async function refresh() {
      const request = ++latest
      try {
        const data = await fetchMyProfileSummary()
        if (request !== latest) return
        if (data.userId !== userId) throw new Error('Account changed')
        setSummary(data)
        setFailed(false)
      } catch {
        if (request !== latest) return
        setSummary(null)
        setSheet(null)
        setFailed(true)
      }
    }
    function onVisible() {
      if (document.visibilityState === 'visible') void refresh()
    }
    void refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      latest++
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, attempt])

  const close = () => setSheet(null)
  function renderCount(value?: number, balance = false) {
    if (value == null) return <strong>—</strong>
    const full = formatNumber(value, locale)
    const text = balance && value < 100_000 ? full : formatCount(value, locale)
    return <strong title={text === full ? undefined : full}>{text}</strong>
  }

  const stats = {
    influence: summary?.influence.authority,
    following: summary?.following,
    followers: summary?.followers,
  }
  return (
    <>
      <div className="me-app-home__stats" aria-busy={!summary && !failed}>
        <Link className="me-app-home__stat" href="/me/pet?tab=tasks"
          aria-label={summary ? m.pixelPet.balance(summary.availableStars) : labels.starBalance}>
          {renderCount(summary?.availableStars, true)}
          <span>{labels.starBalance}</span>
        </Link>
        {(['influence', 'following', 'followers'] as const).map(key => (
          <button key={key} type="button" className="me-app-home__stat" disabled={!summary}
            aria-haspopup="dialog" onClick={() => setSheet(key)}>
            {renderCount(stats[key])}
            <span>{labels[key]}</span>
          </button>
        ))}
      </div>
      {failed && (
        <div className="me-app-home__error" role="status">
          {m.social.common.loadFailed}
          <button type="button" onClick={() => { setFailed(false); setAttempt(n => n + 1) }}>
            {m.social.common.retry}
          </button>
        </div>
      )}
      {summary && (
        <>
          <InfluenceSheet open={sheet === 'influence'} influence={summary.influence} isSelf onClose={close} />
          <FollowListSheet userId={userId} kind={sheet === 'influence' ? null : sheet}
            counts={summary} onKindChange={setSheet} onClose={close} />
        </>
      )}
    </>
  )
}

function MeActionRow({
  icon,
  label,
  onClick,
  quiet,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  quiet?: boolean
}) {
  return (
    <button
      type="button"
      className={`me-app-home__row me-app-home__row--btn${quiet ? ' me-app-home__row--quiet' : ''}`}
      onClick={onClick}
    >
      <span className="me-app-home__row-icon" aria-hidden>
        {icon}
      </span>
      <span className="me-app-home__row-label">{label}</span>
      <ChevronRight className="me-app-home__chevron" size={18} strokeWidth={1.75} aria-hidden />
    </button>
  )
}

export function MeAppHome({
  view,
  avatarSrc,
  incomplete,
  avatarBusy,
  onChangeAvatar,
  onInvite,
  onShare,
}: MeAppHomeProps) {
  const { logout } = useAuth()
  const { m } = useLocale()

  return (
    <div className="me-app-home">
      <div className="me-app-home__profile">
        <button
          type="button"
          className="me-app-home__avatar-btn"
          aria-label={m.social.profile.changeAvatar}
          disabled={avatarBusy}
          onClick={onChangeAvatar}
        >
          <AvatarImage src={avatarSrc} alt="" className="me-app-home__avatar" />
        </button>
        <Link href={`/u/${view.userId}`} className="me-app-home__profile-main">
          <span className="me-app-home__profile-text">
            <span className="me-app-home__name">{view.displayName}</span>
            {view.bio.trim() ? <span className="me-app-home__role">{bioFirstLine(view.bio)}</span> : null}
          </span>
          <span className="me-app-home__profile-link">
            {m.social.profile.profileLink}
            <ChevronRight className="me-app-home__chevron" size={18} strokeWidth={1.75} aria-hidden />
          </span>
        </Link>
      </div>

      <MeStats key={view.userId} userId={view.userId} />

      <section className="me-app-home__group" aria-label={m.account.card}>
        <MeRow
          href="/me/edit"
          icon={<CreditCard size={22} strokeWidth={1.5} />}
          label={m.profile.edit}
          hint={incomplete ? m.social.onboarding.complete : undefined}
        />
        <AtlasLink key={view.userId} userId={view.userId} />
        <MeRow href="/me/pet" icon={<Orbit size={22} strokeWidth={1.5} />} label={m.pixelPet.mine} />
      </section>

      <section className="me-app-home__group">
        <MeRow href="/career" icon={<Clock3 size={22} strokeWidth={1.5} />} label={m.social.profile.career} />
        <MeRow href="/automations" icon={<Zap size={22} strokeWidth={1.5} />} label={m.social.automation.title} />
      </section>

      <section className="me-app-home__group">
        <MeRow
          href="/me?tab=settings"
          icon={<Settings size={22} strokeWidth={1.5} />}
          label={m.account.settings}
        />
      </section>

      <section className="me-app-home__group">
        <MeActionRow
          icon={<UserPlus size={22} strokeWidth={1.5} />}
          label={m.profile.inviteFriend}
          onClick={onInvite}
        />
        <MeActionRow icon={<Share2 size={22} strokeWidth={1.5} />} label={m.profile.share} onClick={onShare} />
      </section>

      <section className="me-app-home__group me-app-home__group--last">
        <MeRow
          href="/me/accounts"
          icon={<ArrowLeftRight size={22} strokeWidth={1.5} />}
          label={m.account.switchAccount}
        />
        <MeActionRow
          icon={<LogOut size={22} strokeWidth={1.5} />}
          label={m.account.signOut}
          onClick={() => void logout()}
          quiet
        />
      </section>

    </div>
  )
}
