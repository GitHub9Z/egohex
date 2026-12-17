'use client'

import Link from 'next/link'
import { Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PageShell } from '@/components/social/PageShell'
import { EmptyState } from '@/components/EmptyState'
import { useAuth } from '@/context/AuthContext'
import { fetchMyStars, type MyStars } from '@/api/industry'

const EMPTY: MyStars = { items: [], topicInfluence: 0, dividend: 0 }

export function StarPage() {
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const [data, setData] = useState<MyStars>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (authLoading) return
    if (!user) { setData(EMPTY); setLoading(false); return }
    let active = true
    setLoading(true)
    setFailed(false)
    void fetchMyStars()
      .then((next) => { if (active) setData(next) })
      .catch(() => { if (active) setFailed(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user, authLoading, reloadKey])

  return (
    <PageShell title="我的 Star" paper>
      <div className="star-page">
        {loading || authLoading ? <p className="s-empty">加载中…</p> : !user ? (
          <EmptyState description="登录后查看你的 Star">
            <button type="button" className="s-btn s-btn--primary" onClick={() => requestSignIn()}>登录</button>
          </EmptyState>
        ) : failed ? (
          <EmptyState description="加载失败，请检查网络后重试">
            <button type="button" className="s-btn" onClick={() => setReloadKey((k) => k + 1)}>重试</button>
          </EmptyState>
        ) : data.items.length === 0 ? (
          <EmptyState description="在博客里写下你看到的行业新动态，系统会把它提炼成事件。第一个发布的人拿到这个事件的 Star，之后事件下所有博客带来的影响力，你都能额外获得 20% 分红。">
            <Link href="/feed?compose=note" className="s-btn s-btn--primary">写一篇博客</Link>
          </EmptyState>
        ) : (
          <>
            <div className="star-page__stats">
              <div><span>Star</span><strong>{data.items.length}</strong></div>
              <div><span>事件影响力</span><strong>{data.topicInfluence}</strong></div>
              <div><span>Star 分红</span><strong>+{data.dividend}</strong></div>
            </div>
            <p className="star-page__rule">
              事件下所有相关博客（含你自己后续发的）获得的影响力，按 20% 额外分给你，不扣博客作者的收益。
            </p>
            <ul className="star-page__list">
              {data.items.map((item) => (
                <li key={item.event.id} className="star-item">
                  <div className="star-item__head">
                    <span className="star-item__badge"><Star size={11} fill="currentColor" aria-hidden />Star</span>
                    <span className="star-item__industry">{item.event.industryName?.split(' / ').pop() ?? item.event.industryId}</span>
                    <time dateTime={item.event.eventDate}>{item.event.eventDate.slice(0, 10)}</time>
                  </div>
                  <Link href={`/industry/events/${encodeURIComponent(item.event.id)}`} className="star-item__title">
                    {item.event.title}
                  </Link>
                  {item.event.summary ? <p>{item.event.summary}</p> : null}
                  {item.quote && item.postId ? (
                    <Link href={`/p/${item.postId}`} className="star-item__quote">“{item.quote}”</Link>
                  ) : null}
                  <div className="star-item__foot">
                    <span>{item.event.evidenceCount} 篇相关博客 · 事件影响力 {item.event.topicInfluence}</span>
                    <b>分红 +{item.dividend}</b>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </PageShell>
  )
}
