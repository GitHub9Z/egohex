'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { StarMark } from '@/components/StarMark'
import { starText } from '@/components/starText'
import { useEffect, useState } from 'react'
import { PageShell } from '@/components/social/PageShell'
import { EmptyState } from '@/components/EmptyState'
import { useAuth } from '@/context/AuthContext'
import { fetchMyStars, type MyStars } from '@/api/industry'

const EMPTY: MyStars = { items: [], topicInfluence: 0, dividend: 0, available: 0, spent: 0 }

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
    <PageShell title={starText('我的 Star')} backFallback="/me" paper>
      <div className="star-page">
        {user && !loading && !failed && !authLoading && (
          <div className="star-page__balance">
            <div>
              <span>可用余额</span>
              <strong>{data.available}</strong>
              <span>已用 {data.spent}</span>
            </div>
            <Link className="star-page__pet" href="/me/pet">
              我的宠物<ChevronRight size={16} aria-hidden />
            </Link>
          </div>
        )}
        {loading || authLoading ? <p className="s-empty">加载中…</p> : !user ? (
          <EmptyState description={starText('登录后查看你的 Star')}>
            <button type="button" className="s-btn s-btn--primary" onClick={() => requestSignIn()}>登录</button>
          </EmptyState>
        ) : failed ? (
          <EmptyState description="加载失败，请检查网络后重试">
            <button type="button" className="s-btn" onClick={() => setReloadKey((k) => k + 1)}>重试</button>
          </EmptyState>
        ) : data.items.length === 0 ? (
          <EmptyState description={starText('在博客里写下行业新动态。每个有效事件的首发者获得 1 Star，并额外获得相关博客影响力的 20% 分红。')}>
            <Link href="/feed?compose=note" className="s-btn s-btn--primary">写一篇博客</Link>
          </EmptyState>
        ) : (
          <>
            <div className="star-page__stats">
              <div><span>累计首发</span><strong>{data.items.length}</strong></div>
              <div><span>事件影响力</span><strong>{data.topicInfluence}</strong></div>
              <div><span>分红影响力</span><strong>+{data.dividend}</strong></div>
            </div>
            <p className="star-page__rule">
              每首发一个有效事件可得 <StarMark amount={1} />，可用于认领宠物或购买服饰。消费后保留首发归属和 20% 的影响力分红，博客作者的收益不受影响。
            </p>
            <ul className="star-page__list">
              {data.items.map((item) => (
                <li key={item.event.id} className="star-item">
                  <div className="star-item__head">
                    <StarMark badge />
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
