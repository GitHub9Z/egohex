'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { PageShell } from '@/components/social/PageShell'
import { EmptyState } from '@/components/EmptyState'
import { useAuth } from '@/context/AuthContext'
import { fetchMyWitnesses, type MyWitnessItem } from '@/api/industry'

export function WitnessPage() {
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const [items, setItems] = useState<MyWitnessItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (authLoading) return
    if (!user) { setItems([]); setLoading(false); return }
    let active = true
    setLoading(true)
    void fetchMyWitnesses()
      .then((list) => { if (active) setItems(list) })
      .catch(() => { if (active) setItems([]) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user, authLoading])

  const firstCount = items.filter((item) => item.role === 'first').length
  const coCount = items.length - firstCount
  const influence = items.reduce((sum, item) => sum + item.witnessInfluence, 0)

  return (
    <PageShell title="我的行业见证" paper>
      <div className="witness-page">
        <div className="witness-page__stats">
          <div><span>首发见证</span><strong>{firstCount}</strong></div>
          <div><span>联合见证</span><strong>{coCount}</strong></div>
          <div><span>见证影响力</span><strong>{influence}</strong></div>
        </div>
        {loading ? <p className="s-empty">加载中…</p> : !user ? (
          <EmptyState description="登录后查看你的行业见证">
            <button type="button" className="s-btn s-btn--primary" onClick={() => requestSignIn()}>登录</button>
          </EmptyState>
        ) : items.length === 0 ? (
          <EmptyState description="发布包含行业事件的博客后，会成为行业见证。">
            <Link href="/feed" className="s-btn s-btn--primary">去发布</Link>
          </EmptyState>
        ) : (
          <ul className="witness-page__list">
            {items.map((item) => (
              <li key={`${item.role}-${item.event.id}`} className="witness-item">
                <div className="witness-item__head">
                  <span className={`witness-item__role${item.role === 'first' ? ' is-first' : ''}`}>
                    {item.role === 'first' ? '首发见证' : '联合见证'}
                  </span>
                  <time>{item.event.eventDate.slice(0, 10)}</time>
                </div>
                <strong>{item.event.title}</strong>
                <p>{item.event.summary}</p>
                {item.quote ? <blockquote>{item.quote}</blockquote> : null}
                <div className="witness-item__foot">
                  <span>{item.event.industryName ?? item.event.industryId}</span>
                  {item.role === 'first' ? <b>见证影响力 +{item.witnessInfluence}</b> : null}
                  <Link href={`/feed?mode=industry&industryId=${encodeURIComponent(item.event.industryId)}`}>查看时间轴 →</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </PageShell>
  )
}
