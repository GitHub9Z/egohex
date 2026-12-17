'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  Clock3,
  ChevronRight,
  CreditCard,
  ArrowLeftRight,
  LogOut,
  Settings,
  Share2,
  UserPlus,
  UserRound,
  Zap,
} from 'lucide-react'
import { AvatarImage } from '@/components/AvatarImage'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { bioFirstLine } from '@/lib/bioDisplay'
import type { UserCardView } from '@/types/userCard'
import './MeAppHome.css'

type MeAppHomeProps = {
  view: UserCardView
  avatarSrc: string
  incomplete?: boolean
  avatarBusy?: boolean
  onChangeAvatar: () => void
  onCompleteProfile: () => void
  onInvite: () => void
  onShare: () => void
}

type RowProps = {
  href: string
  icon: ReactNode
  label: ReactNode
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
  avatarBusy,
  onChangeAvatar,
  onCompleteProfile,
  onInvite,
  onShare,
}: MeAppHomeProps) {
  const { logout } = useAuth()
  const { m } = useLocale()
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

      <div className="me-app-home__profile">
        <button
          type="button"
          className="me-app-home__avatar-btn"
          aria-label={m.social.profile.avatar}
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
          <ChevronRight className="me-app-home__chevron" size={20} strokeWidth={1.75} aria-hidden />
        </Link>
      </div>

      <section className="me-app-home__group" aria-label={m.account.card}>
        <MeRow
          href="/me/edit"
          icon={<CreditCard size={22} strokeWidth={1.5} />}
          label={m.profile.edit}
        />
        <MeRow
          href={`/u/${view.userId}`}
          icon={<UserRound size={22} strokeWidth={1.5} />}
          label={m.social.nav.myProfile}
        />
      </section>

      <section className="me-app-home__group">
        <MeRow href="/career" icon={<Clock3 size={22} strokeWidth={1.5} />} label="职业体检" />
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