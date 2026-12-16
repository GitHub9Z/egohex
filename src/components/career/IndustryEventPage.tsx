'use client'

import Link from 'next/link'
import { Eye, FileText, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ApiError, api } from '@/api/http'
import { AvatarImage } from '@/components/AvatarImage'
import { EmptyState } from '@/components/EmptyState'
import { PageShell } from '@/components/social/PageShell'
import { PostCard } from '@/components/social/PostCard'
import { useAuth } from '@/context/AuthContext'
import type { IndustryEventDetail } from '@/types/events'
import type { ClientPost } from '@/types/post'
import { EVENT_TYPE_LABEL, eventDateLabel, formatImpactMonths, impactArrow, impactDirection } from './industryEventFormat'
import './IndustryEventPage.css'

export function IndustryEventPage({ eventId }: { eventId: string }) {
  const { loading: authLoading } = useAuth()
  const [event, setEvent] = useState<IndustryEventDetail | null>(null)
  const [error, setError] = useState<'missing' | 'failed' | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (authLoading) return
    let active = true
    setError(null)
    api<{ event: IndustryEventDetail }>(`/api/industry/events/${encodeURIComponent(eventId)}`)
      .then((data) => { if (active) setEvent(data.event) })
      .catch((e) => { if (active) setError(e instanceof ApiError && e.status === 404 ? 'missing' : 'failed') })
    return () => { active = false }
  }, [eventId, authLoading, reloadKey])

  const updatePost = (post: ClientPost) =>
    setEvent((prev) => prev && { ...prev, posts: prev.posts.map((item) => (item.post.id === post.id ? { ...item, post } : item)) })
  const removePost = (id: string) =>
    setEvent((prev) => prev && { ...prev, posts: prev.posts.filter((item) => item.post.id !== id) })

  return (
    <PageShell title="行业事件">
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
                {event.industryName ? (
                  <Link href={`/feed?mode=industry&industryId=${encodeURIComponent(event.industryId)}`}>
                    {event.industryName.split(' / ').pop()}
                  </Link>
                ) : null}
                <time dateTime={event.eventDate}>{eventDateLabel(event)}</time>
              </div>
              <h1>{event.title}</h1>
              {event.summary ? <p className="event-page__summary">{event.summary}</p> : null}
              <p className="event-page__impact" data-trend={impactDirection(event.impactMonths)}>
                行业寿命<b>{event.impactMonths ? `${impactArrow(event.impactMonths)}${formatImpactMonths(event.impactMonths)}` : '不变'}</b>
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
                {event.firstWitness ? (
                  <Link href={`/u/${event.firstWitness.id}`} className="event-page__witness">
                    <AvatarImage src={event.firstWitness.image} alt="" className="event-page__avatar" />
                    <span><strong>{event.firstWitness.name}</strong>首发见证</span>
                  </Link>
                ) : <span />}
                <span className="event-page__stats">
                  <span title="相关帖子"><FileText size={13} aria-hidden />{event.evidenceCount}</span>
                  <span title="查看次数"><Eye size={13} aria-hidden />{event.viewCount}</span>
                  <span title="首发见证影响力"><Sparkles size={13} aria-hidden />+{event.witnessInfluence}</span>
                </span>
              </div>
            </header>

            <section className="event-page__posts" aria-labelledby="event-posts-title">
              <h2 id="event-posts-title">相关帖子<em>{event.posts.length}</em></h2>
              {event.posts.length ? (
                <ol>
                  {event.posts.map((item) => (
                    <li key={item.post.id}>
                      <span className={`event-page__role${item.role === 'first' ? ' is-first' : ''}`}>
                        {item.role === 'first' ? '首发见证' : '补充证据'}
                      </span>
                      <PostCard post={item.post} onChange={updatePost} onDeleted={removePost} />
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState compact description="相关帖子已删除，或仅作者好友可见" />
              )}
            </section>
          </>
        )}
      </div>
    </PageShell>
  )
}
