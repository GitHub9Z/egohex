'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { useToast } from '@/components/Toast'
import { fetchFriendRequests, respondFriendRequest, withdrawFriendRequest, type FriendRequestItem } from '@/api/friendRequests'
import { AvatarImage } from '@/components/AvatarImage'
import { EmptyState } from '@/components/EmptyState'
import { PageShell } from './PageShell'
import { EhcAmount } from '@/components/EhcAmount'
import './RequestsPage.css'

function ReferralTimeline({ item, selfId }: { item: FriendRequestItem; selfId: string }) {
  const path = item.referralPath ?? []
  if (!path.length) return null
  const approved = new Set(item.referralApprovedIds ?? [])
  return (
    <div className="referral-timeline">
      <p className="referral-timeline__title">人脉引荐进度</p>
      <ol>
        {path.slice(1).map((p) => {
          const done = approved.has(p.id)
          const waiting = item.referralWaitingId === p.id
          return (
            <li key={p.id} className={done ? 'is-done' : waiting ? 'is-waiting' : ''}>
              <span className="referral-timeline__dot" aria-hidden />
              <span className="referral-timeline__name">{p.name}{p.id === selfId ? '（你）' : ''}</span>
              <em>{done ? '已同意' : waiting ? (p.id === selfId ? '等待你确认' : '等待确认') : '待传递'}</em>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function RequestsPage() {
  const { user, loading: authLoading } = useAuth()
  const { m } = useLocale()
  const { toast } = useToast()
  const [items, setItems] = useState<FriendRequestItem[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setItems(await fetchFriendRequests())
    } catch {
      setItems([])
    }
  }, [])

  useEffect(() => {
    if (authLoading || !user) return
    void load()
  }, [authLoading, user, load])

  const respond = async (id: string, action: 'accept' | 'reject') => {
    setBusy(id)
    try {
      await respondFriendRequest(id, action)
      toast(action === 'accept' ? m.profile.friendAccepted : m.profile.friendRejected)
      await load()
    } catch (e) {
      toast(e instanceof Error ? e.message : m.profile.agentFailed)
    } finally {
      setBusy(null)
    }
  }

  const incoming = (items ?? []).filter((x) => x.direction === 'incoming' && x.status === 'pending')
  const outgoing = (items ?? []).filter((x) => x.direction === 'outgoing' && x.status === 'pending')
  const history = (items ?? []).filter((x) => x.status !== 'pending')

  return (
    <PageShell title={m.profile.friendRequestsTitle}>
      {!user && !authLoading ? (
        <EmptyState inCard description={m.social.common.signInRequired}>
          <a className="s-btn s-btn--primary" href="/?auth=1">
            {m.social.common.signIn}
          </a>
        </EmptyState>
      ) : null}

      {user ? (
        <>
          <section className="requests-section">
            <h2>{m.profile.incomingRequests}</h2>
            {incoming.length ? (
              <ul className="requests-list">
                {incoming.map((r) => (
                  <li key={r.id} className="requests-item s-card">
                    <Link href={`/u/${r.person.id}`} className="requests-item__who">
                      <AvatarImage src={r.person.image} alt="" className="requests-item__avatar" />
                      <span>
                        <strong>{r.person.name}</strong>
                        <span className="requests-item__meta">
                          {r.referral
                            ? '人脉引荐 · 通过后继续传递'
                            : r.type === 'paid' && r.amount
                              ? <>{m.profile.paidConnect} · <EhcAmount value={r.amount} /></>
                              : m.profile.friendRequest}
                          {r.note ? ` · ${r.note}` : ''}
                        </span>
                      </span>
                    </Link>
                    <div className="requests-item__actions">
                      <button type="button" className="s-btn s-btn--dark s-btn--sm" disabled={busy === r.id} onClick={() => void respond(r.id, 'accept')}>
                        {m.profile.acceptRequest}
                      </button>
                      <button type="button" className="s-btn s-btn--ghost s-btn--sm" disabled={busy === r.id} onClick={() => void respond(r.id, 'reject')}>
                        {m.profile.rejectRequest}
                      </button>
                    </div>
                    <ReferralTimeline item={r} selfId={user.id} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact description={m.profile.noIncomingRequests} />
            )}
          </section>

          {outgoing.length ? (
            <section className="requests-section">
              <h2>{m.profile.outgoingRequests}</h2>
              <ul className="requests-list">
                {outgoing.map((r) => (
                  <li key={r.id} className="requests-item s-card">
                    <span className="requests-item__who">
                      <AvatarImage src={r.person.image} alt="" className="requests-item__avatar" />
                      <span>
                        <strong>{r.person.name}</strong>
                        <span className="requests-item__meta">{r.referral ? '等待链路引荐确认' : m.profile.requestPending}</span>
                      </span>
                    </span>
                    <button
                      type="button"
                      className="s-btn s-btn--quiet s-btn--sm"
                      disabled={busy === r.id}
                      onClick={async () => {
                        setBusy(r.id)
                        try {
                          await withdrawFriendRequest(r.id)
                          await load()
                        } finally {
                          setBusy(null)
                        }
                      }}
                    >
                      {m.profile.withdrawRequest}
                    </button>
                    <ReferralTimeline item={r} selfId={user.id} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {history.length ? (
            <section className="requests-section">
              <h2>{m.profile.requestHistory}</h2>
              <ul className="requests-list">
                {history.map((r) => (
                  <li key={r.id} className="requests-item s-card">
                    <span className="requests-item__who">
                      <AvatarImage src={r.person.image} alt="" className="requests-item__avatar" />
                      <span>
                        <strong>{r.person.name}</strong>
                        <span className="requests-item__meta">{m.profile.requestStatus[r.status as 'accepted' | 'rejected' | 'expired' | 'withdrawn']}</span>
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
    </PageShell>
  )
}
