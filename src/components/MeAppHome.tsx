'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  Bell,
  ChevronRight,
  CreditCard,
  LogOut,
  MessageCircle,
  Newspaper,
  Receipt,
  Settings,
  Share2,
  UserPlus,
  UserRound,
  Users,
  Zap,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { fetchUnreadCount } from '@/api/social'
import { AvatarImage } from '@/components/AvatarImage'
import { ECoinDisplay } from '@/components/ECoinDisplay'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import type { UserCardView } from '@/types/userCard'
import './MeAppHome.css'

type MeAppHomeProps = {
  view: UserCardView
  avatarSrc: string
  incomplete?: boolean
  onCompleteProfile: () => void
  onInvite: () => void
  onShare: () => void
  shareNote: string | null
}

type RowProps = {
  href: string
  icon: ReactNode
  label: string
  badge?: string
}

function MeRow({ href, icon, label, badge }: RowProps) {
  return (
    <Link href={href} className="me-app-home__row">
      <span className="me-app-home__row-icon" aria-hidden>
        {icon}
      </span>
      <span className="me-app-home__row-label">{label}</span>
      {badge ? <span className="me-app-home__badge">{badge}</span> : null}
      <ChevronRight className="me-app-home__chevron" size={18} strokeWidth={1.75} aria-hidden />
    </Link>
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
  onCompleteProfile,
  onInvite,
  onShare,
  shareNote,
}: MeAppHomeProps) {
  const { logout } = useAuth()
  const { locale, m } = useLocale()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    let cancelled = false
    void fetchUnreadCount()
      .then((n) => {
        if (!cancelled) setUnread(n)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const unreadBadge = unread > 0 ? (unread > 99 ? '99+' : String(unread)) : undefined

  return (
    <div className="me-app-home">
      {incomplete ? (
        <div className="me-app-home__banner" role="status">
          <span>{m.social.onboarding.incompleteBanner}</span>
          <button type="button" className="me-app-home__banner-btn" onClick={onCompleteProfile}>
            {m.social.onboarding.complete}
          </button>
        </div>
      ) : null}

      <Link href={`/u/${view.userId}`} className="me-app-home__profile">
        <AvatarImage src={avatarSrc} alt="" className="me-app-home__avatar" />
        <span className="me-app-home__profile-text">
          <span className="me-app-home__name">{view.displayName}</span>
          {view.role.trim() ? <span className="me-app-home__role">{view.role}</span> : null}
          <span className="me-app-home__value">
            <ECoinDisplay value={view.value.totalValue} variant="inline" locale={locale} />
          </span>
        </span>
        <ChevronRight className="me-app-home__chevron" size={20} strokeWidth={1.75} aria-hidden />
      </Link>

      <section className="me-app-home__group" aria-label={m.account.card}>
        <MeRow
          href="/me?edit=1"
          icon={<CreditCard size={22} strokeWidth={1.5} />}
          label={m.profile.edit}
        />
        <MeRow
          href={`/u/${view.userId}`}
          icon={<UserRound size={22} strokeWidth={1.5} />}
          label={m.social.nav.myProfile}
        />
      </section>

      <section className="me-app-home__group" aria-label={m.appTabs.aria}>
        <MeRow href="/network" icon={<Users size={22} strokeWidth={1.5} />} label={m.account.network} />
        <MeRow
          href="/messages"
          icon={<MessageCircle size={22} strokeWidth={1.5} />}
          label={m.account.messages}
        />
        <MeRow href="/feed" icon={<Newspaper size={22} strokeWidth={1.5} />} label={m.social.nav.feed} />
      </section>

      <section className="me-app-home__group">
        <MeRow
          href="/notifications"
          icon={<Bell size={22} strokeWidth={1.5} />}
          label={m.social.nav.notifications}
          badge={unreadBadge}
        />
        <MeRow href="/wallet" icon={<Receipt size={22} strokeWidth={1.5} />} label={m.social.nav.wallet} />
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
        <MeActionRow
          icon={<LogOut size={22} strokeWidth={1.5} />}
          label={m.account.signOut}
          onClick={() => void logout()}
          quiet
        />
      </section>

      {shareNote ? (
        <p className="me-app-home__toast" role="status">
          {shareNote}
        </p>
      ) : null}
    </div>
  )
}