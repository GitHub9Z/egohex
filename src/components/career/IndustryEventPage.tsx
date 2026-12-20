'use client'

import Link from 'next/link'
import { ArrowUpRight, ChevronDown, ChevronRight } from 'lucide-react'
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
    api<{ event: IndustryEventDetail }>(`/api/industry/events/${encodeURIComponent(eventId)}`)
      .then((data) => {
        if (active) {
          setError(null)
          setEvent(data.event)
        }
      })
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
  const removePost = (id: string) => {
    setEvent(prev => prev && { ...prev, posts: prev.posts.filter(item => item.post.id !== id) })
    setReloadKey(k => k + 1)
  }
  const industries = event?.industryIds ?? (event ? [event.industryId] : [])
  const impact = event && industries.includes(event.industryId) ? event.impactMonths : 0

  return (
    <PageShell title="行业事件" paper>
      <div className="event-page">
        {error === 'missing' ? (
          <EmptyState description="这个事件不存在或已被移除" />
        ) : error ? (
          <EmptyState description="加载失败，请检查网络后重试">
            <button type="button" className="s-btn" onClick={() => { setError(null); setReloadKey(k => k + 1) }}>重试</button>
          </EmptyState>
        ) : !event ? (
          <div className="event-page__skeleton" aria-busy="true" aria-label="加载中">
            <span /><span /><span />
          </div>
        ) : (
          <>
            <header className="event-page__hero">
              <div className="event-page__meta">
                <strong>{EVENT_TYPE_LABEL[event.eventType] ?? '行业事件'}</strong>
                <time dateTime={event.eventDate}>{eventDateLabel(event)}</time>
              </div>
              <h1>{event.title}</h1>
              {event.summary && event.summary !== event.title && <p className="event-page__summary">{event.summary}</p>}
              {event.starOwner && (
                <Link href={'/u/' + encodeURIComponent(event.starOwner.id)} className="event-page__owner">
                  <AvatarImage src={event.starOwner.image} alt="" className="event-page__avatar" />
                  <strong>{event.starOwner.name}</strong>
                  <span><StarMark /> 首发</span>
                  <ChevronRight size={14} aria-hidden />
                </Link>
              )}
              <dl className="event-page__metrics">
                <div>
                  <dt title={industryNode(event.industryId)?.name}>行业寿命变化</dt>
                  <dd data-trend={impactDirection(impact)}>
                    {impact ? impactArrow(impact) + ' ' + formatImpactMonths(impact) : '不变'}
                  </dd>
                </div>
                <div><dt>事件影响力</dt><dd>{event.topicInfluence.toLocaleString()}</dd></div>
                <div><dt>阅读</dt><dd>{(event.viewCount ?? 0).toLocaleString()}</dd></div>
              </dl>
              <dl className="event-page__facts">
                {!!industries.length && <div>
                  <dt>涉及行业</dt>
                  <dd>{industries.map(id => (
                    <Link key={id} href={'/feed?mode=industry&industryId=' + encodeURIComponent(id)}>
                      {industryNode(id)?.name ?? event.industryName ?? id}<ArrowUpRight size={13} aria-hidden />
                    </Link>
                  ))}</dd>
                </div>}
                {!!event.entities?.length && <div><dt>相关方</dt><dd>{event.entities.join('、')}</dd></div>}
                {!!event.affectedRoles?.length && <div><dt>影响岗位</dt><dd>{event.affectedRoles.join('、')}</dd></div>}
              </dl>
            </header>

            <section className="event-page__posts" aria-labelledby="event-posts-title">
              <h2 id="event-posts-title">相关博客 <span>{event.posts.length}</span></h2>
              {event.posts.length ? (
                <ol>
                  {event.posts.map(({ post, quote, role }) => (
                    <li key={post.id}>
                      <PostCard flat post={{ ...post, events: post.events?.filter(e => e.id !== event.id) }}
                        onChange={updatePost} onDeleted={removePost} />
                      {quote && <details className="event-page__source">
                        <summary>{role === 'first' ? '查看首发原句' : '查看相关原句'}<ChevronDown size={14} aria-hidden /></summary>
                        <blockquote>{quote}</blockquote>
                      </details>}
                    </li>
                  ))}
                </ol>
              ) : <EmptyState compact description="暂无可查看的公开博客" />}
            </section>
          </>
        )}
      </div>
    </PageShell>
  )
}
