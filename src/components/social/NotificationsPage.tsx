'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { fetchNotifications, markNotificationsRead } from '@/api/social'
import { AvatarImage } from '@/components/AvatarImage'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { formatNumber, formatRelative } from '@/lib/socialFormat'
import type { ClientNotification } from '@/types/notification'
import { EmptyState } from '@/components/EmptyState'
import { ListRowsSkeleton } from '@/components/skeletons/PageSkeletons'
import { PageShell } from './PageShell'

export function NotificationsPage() {
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const { locale, m } = useLocale()
  const s = m.social
  const [items, setItems] = useState<ClientNotification[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (authLoading || !user) return
    void fetchNotifications()
      .then((list) => {
        setItems(list)
        // 打开页面即视为已读；列表里仍高亮本次的未读项，方便用户看清哪些是新的
        if (list.some((n) => !n.read)) {
          void markNotificationsRead().then(() => window.dispatchEvent(new Event('egohex:messages-updated')))
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : s.common.loadFailed))
  }, [authLoading, user, s.common.loadFailed])

  const text = (n: ClientNotification) => {
    const name = n.actor?.name ?? ''
    const extra =
      n.type === 'unlock' || n.type === 'income'
        ? n.amount
          ? formatNumber(n.amount, locale)
          : ''
        : n.text
    return s.notifications.text[n.type](name, extra)
  }

  return (
    <PageShell title={s.notifications.title}>
      {!authLoading && !user ? (
        <EmptyState inCard description={s.common.signInRequired}>
          <button type="button" className="s-btn s-btn--primary" onClick={() => requestSignIn()}>
            {s.common.signIn}
          </button>
        </EmptyState>
      ) : null}
      {error ? <p className="s-error">{error}</p> : null}
      {authLoading || (user && !items && !error) ? <ListRowsSkeleton /> : null}
      {items && !items.length ? <EmptyState inCard description={s.notifications.empty} /> : null}
      {items?.length ? (
        <ul className="s-list s-card">
          {items.map((n) => {
            const inner = (
              <>
                {n.actor ? (
                  <AvatarImage src={n.actor.image} alt="" className="s-list__avatar" />
                ) : (
                  <span className="s-list__avatar" aria-hidden />
                )}
                <span className="s-list__main">
                  {text(n)}
                  <span className="s-list__time">{formatRelative(n.createdAt, locale, m)}</span>
                </span>
              </>
            )
            const cls = `s-list__item${n.read ? '' : ' is-unread'}`
            return (
              <li key={n.id}>
                {n.link ? (
                  n.link.startsWith('/?') ? (
                    <a href={n.link} className={cls}>
                      {inner}
                    </a>
                  ) : (
                    <Link href={n.link} className={cls}>
                      {inner}
                    </Link>
                  )
                ) : (
                  <div className={cls}>{inner}</div>
                )}
              </li>
            )
          })}
        </ul>
      ) : null}
    </PageShell>
  )
}
