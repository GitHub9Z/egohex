import Link from 'next/link'
import { Bell, UserRoundPlus } from 'lucide-react'
import { AvatarImage } from '@/components/AvatarImage'
import { EmptyState } from '@/components/EmptyState'
import { useLocale } from '@/context/LocaleContext'
import { dmInboxPreview } from '@/lib/dmInboxPreview'
import { formatNotification, formatRelative } from '@/lib/socialFormat'
import type { InboxGroup, InboxItem } from '@/types/messages'
import { DmInboxSkeleton } from './DmSkeletons'
import type { useInbox } from './useInbox'

export type DmSelection = {
  activePeerId: string | null
  onActivePeerChange: (peerId: string | null) => void
}

export type DmInboxProps = DmSelection & ReturnType<typeof useInbox>

function InboxSummary({ text, item }: { text: string; item: InboxItem }) {
  const { m } = useLocale()
  const { unreadCount } = item
  const label = item.kind === 'friend_request' ? m.messages.pendingFriends(unreadCount) : m.messages.unread(unreadCount)
  return (
    <span className="dm-inbox__summary">
      <span className="dm-inbox__preview">{dmInboxPreview(text)}</span>
      {unreadCount > 0 && (
        <span className="dm-inbox__badge" aria-label={label}>{unreadCount > 99 ? '99+' : unreadCount}</span>
      )}
    </span>
  )
}

function InboxGroupRow({ item }: { item: InboxGroup }) {
  const { locale, m } = useLocale()
  const notice = item.kind === 'notification'
  const Icon = notice ? Bell : UserRoundPlus
  const preview = () => {
    if (notice) return item.latest ? formatNotification(item.latest, locale, m) : m.social.notifications.empty
    if (!item.latest) return m.profile.noIncomingRequests
    if (item.latest.referral) return m.messages.referralFrom(item.latest.name)
    return m.social.notifications.text.friend_request(item.latest.name, item.latest.note)
  }

  return (
    <li className={`dm-inbox__group dm-inbox__group--${item.kind}`}>
      <Link className="dm-inbox__row" href={notice ? '/notifications' : '/requests'}>
        <span className="dm-inbox__avatar dm-inbox__group-icon" aria-hidden><Icon size={20} /></span>
        <span className="dm-inbox__row-body">
          <span className="dm-inbox__row-top">
            <span className="dm-inbox__name">{notice ? m.social.nav.notifications : m.profile.friendRequestsTitle}</span>
            {item.latest && <time className="dm-inbox__time" dateTime={item.latest.createdAt}>
              {formatRelative(item.latest.createdAt, locale, m)}
            </time>}
          </span>
          <InboxSummary text={preview()} item={item} />
        </span>
      </Link>
    </li>
  )
}

export function DmInbox({ items, loadInbox, inboxError, activePeerId, onActivePeerChange }: DmInboxProps) {
  const { locale, m } = useLocale()
  const dm = m.messages
  const sd = m.social.dm
  return (
    <aside className="dm-inbox" aria-label={dm.inboxAria}>
      <h2 className="dm-inbox__title">{dm.inboxTitle}</h2>

      {inboxError && !items ? (
        <EmptyState compact description={inboxError}>
          <button type="button" className="s-btn" onClick={() => loadInbox()}>{m.social.common.retry}</button>
        </EmptyState>
      ) : null}
      {!items && !inboxError ? <DmInboxSkeleton /> : null}
      <ul className="dm-inbox__list">
        {items?.map((t) => {
          if (t.kind !== 'direct') return <InboxGroupRow key={t.kind} item={t} />
          const active = t.peerId === activePeerId
          return (
            <li key={`direct:${t.peerId}`}>
              <button
                type="button"
                className={`dm-inbox__row${active ? ' is-active' : ''}`}
                onClick={() => onActivePeerChange(t.peerId)}
              >
                <AvatarImage src={t.image} alt="" className="dm-inbox__avatar" />
                <span className="dm-inbox__row-body">
                  <span className="dm-inbox__row-top">
                    <span className="dm-inbox__name">{t.name}</span>
                    {t.access === 'incoming_pending' ? <span className="dm-inbox__pending">{dm.incomingTag}</span> : null}
                    {t.access === 'outgoing_pending' ? <span className="dm-inbox__pending">{sd.pendingTag}</span> : null}
                    {t.lastAt ? <span className="dm-inbox__time">{formatRelative(t.lastAt, locale, m)}</span> : null}
                  </span>
                  <InboxSummary text={t.lastBody || dm.noMessagesYet} item={t} />
                </span>
              </button>
            </li>
          )
        })}
        {items && !items.some((t) => t.kind === 'direct') && (
          <li><EmptyState compact description={dm.emptyLead || dm.emptyTitle} /></li>
        )}
      </ul>
    </aside>
  )
}
