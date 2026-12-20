'use client'

import Link from 'next/link'
import { FileText, Flame } from 'lucide-react'
import { StarMark } from '@/components/StarMark'
import { useEffect, useRef, useState } from 'react'
import { ApiError, api } from '@/api/http'
import { AvatarImage } from '@/components/AvatarImage'
import { EmptyState } from '@/components/EmptyState'
import { PageShell } from '@/components/social/PageShell'
import { PostCard } from '@/components/social/PostCard'
import { useAuth } from '@/context/AuthContext'
import { industryNode } from '@/data/industryTaxonomy'
import type { IndustryEventDetail } from '@/types/events'
import type { ClientPost } from '@/types/post'
import { EVENT_TYPE_LABEL, eventDateLabel, formatImpactMonths, impactArrow, impactDirection } from './industryEventFormat'
import './IndustryEventPage.css'

export function IndustryEventPage({ eventId }: { eventId: string }) {
  const { loading: authLoading } = useAuth()
  const [event, setEvent] = useState<IndustryEventDetail | null>(null)
  const [error, setError] = useState<'missing' | 'failed' | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const refreshTimer = useRef(0)

  useEffect(() => {
    if (authLoading) return
    let active = true
    setError(null)
    api<{ event: IndustryEventDetail }>(`/api/industry/events/${encodeURIComponent(eventId)}`)
      .then((data) => { if (active) setEvent(data.event) })
      .catch((e) => { if (active) setError(e instanceof ApiError && e.status === 404 ? 'missing' : 'failed') })
    return () => { active = false }
  }, [eventId, authLoading, reloadKey])

  useEffect(() => () => window.clearTimeout(refreshTimer.current), [])

  /** 点赞/评论等写入账本是异步的，稍后拉一次影响力，避免右下角一直停在旧值 */
  const refreshInfluence = () => {
    window.clearTimeout(refreshTimer.current)
    refreshTimer.current = window.setTimeout(() => {
      api<{ event: IndustryEventDetail }>(`/api/industry/events/${encodeURIComponent(eventId)}`)
        .then((data) => {
          setEvent((prev) => prev && {
            ...prev,
            topicInfluence: data.event.topicInfluence,
            starDividend: data.event.starDividend,
            evidenceCount: data.event.evidenceCount,
          })
        })
        .catch(() => {})
    }, 700)
  }

  const updatePost = (post: ClientPost) => {
    setEvent((prev) => prev && { ...prev, posts: prev.posts.map((item) => (item.post.id === post.id ? { ...item, post } : item)) })
    refreshInfluence()
  }
  const removePost = (id: string) =>
    setEvent((prev) => prev && { ...prev, posts: prev.posts.filter((item) => item.post.id !== id) })

  return (
    <PageShell title="事件">
      <div className="event-page">
        {error === 'missing' ? (
          <EmptyState description="这个事件不存在或已被移除" />
        ) : error ? (
          <EmptyState description="加载失败，请检查网络后重试">
            <button type="button" className="s-btn" onClick={() => setReloadKey((k) => k + 1)}>重试</button>
          </EmptyState>
        ) : !event ? (
          <div className="event-page__skeleton" aria-busy="true" aria-label="加载中">
            <span /><span /><span />
          </div>
        ) : (
          <>
            <header className="event-page__hero">
              <div className="event-page__tags">
                <b>{EVENT_TYPE_LABEL[event.eventType] ?? '事件'}</b>
                {(event.industryIds ?? [event.industryId]).map(id => (
                  <Link key={id} href={`/feed?mode=industry&industryId=${encodeURIComponent(id)}`}>
                    {id !== event.industryId && '关联 · '}
                    {industryNode(id)?.name ?? event.industryName?.split(' / ').pop() ?? id}
                  </Link>
                ))}
                <time dateTime={event.eventDate}>{eventDateLabel(event)}</time>
              </div>
              <h1>{event.title}</h1>
              {event.summary ? <p className="event-page__summary">{event.summary}</p> : null}
              <p className="event-page__impact" data-trend={impactDirection(event.impactMonths)}>
                {industryNode(event.industryId)?.name ?? '主行业'}寿命<b>{event.impactMonths ? `${impactArrow(event.impactMonths)}${formatImpactMonths(event.impactMonths)}` : '不变'}</b>
              </p>
              {event.entities.length || event.affectedRoles.length ? (
                <dl className="event-page__facts">
                  {event.entities.length ? (
                    <div><dt>相关方</dt><dd>{event.entities.map((name) => <span key={name}>{name}</span>)}</dd></div>
                  ) : null}
                  {event.affectedRoles.length ? (
                    <div><dt>影响岗位</dt><dd>{event.affectedRoles.map((name) => <span key={name}>{name}</span>)}</dd></div>
                  ) : null}
                </dl>
              ) : null}
              <div className="event-page__foot">
                {event.starOwner ? (
                  <Link href={`/u/${event.starOwner.id}`} className="event-page__owner">
                    <AvatarImage src={event.starOwner.image} alt="" className="event-page__avatar" />
                    <span><strong>{event.starOwner.name}</strong><span><StarMark /> 首发者</span></span>
                  </Link>
                ) : <span />}
                <span className="event-page__stats">
                  <span title="相关博客"><FileText size={13} aria-hidden />{event.evidenceCount}</span>
                  <span title="事件影响力：事件下所有相关博客获得的影响力之和"><Flame size={13} aria-hidden />{event.topicInfluence}</span>
                </span>
              </div>
            </header>

            <section className="event-page__posts" aria-labelledby="event-posts-title">
              <h2 id="event-posts-title">相关博客<em>{event.posts.length}</em></h2>
              {event.posts.length ? (
                <ol>
                  {event.posts.map((item) => (
                    <li key={item.post.id}>
                      {item.role === 'first' ? (
                        <span className="event-page__star"><StarMark badge /></span>
                      ) : null}
                      <PostCard post={item.post} onChange={updatePost} onDeleted={removePost} />
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState compact description="相关博客已删除，或仅作者好友可见" />
              )}
            </section>
          </>
        )}
      </div>
    </PageShell>
  )
}
