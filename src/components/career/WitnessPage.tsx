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
  const [totalInfluence, setTotalInfluence] = useState(0)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (authLoading) return
    if (!user) { setItems([]); setLoading(false); return }
    let active = true
    setLoading(true)
    setFailed(false)
    void fetchMyWitnesses()
      .then((data) => {
        if (!active) return
        setItems(data.items)
        setTotalInfluence(data.totalInfluence)
      })
      .catch(() => { if (active) setFailed(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user, authLoading, reloadKey])

  const firstCount = items.filter((item) => item.role === 'first').length
  const coCount = items.length - firstCount

  return (
    <PageShell title="我的行业见证" paper>
      <div className="witness-page">
        {loading || authLoading ? <p className="s-empty">加载中…</p> : !user ? (
          <EmptyState description="登录后查看你的行业见证">
            <button type="button" className="s-btn s-btn--primary" onClick={() => requestSignIn()}>登录</button>
          </EmptyState>
        ) : failed ? (
          <EmptyState description="加载失败，请检查网络后重试">
            <button type="button" className="s-btn" onClick={() => setReloadKey((k) => k + 1)}>重试</button>
          </EmptyState>
        ) : items.length === 0 ? (
          <EmptyState description="在博客里写下你看到的行业新动态，系统会把它提炼成事件；第一个记录的人就是首发见证人。">
            <Link href="/feed?compose=note" className="s-btn s-btn--primary">写一篇博客</Link>
          </EmptyState>
        ) : (
          <>
            <div className="witness-page__stats">
              <div><span>首发见证</span><strong>{firstCount}</strong></div>
              <div><span>联合见证</span><strong>{coCount}</strong></div>
              <div><span>见证影响力</span><strong>+{totalInfluence}</strong></div>
            </div>
            <ul className="witness-page__list">
              {items.map((item) => (
                <li key={item.event.id} className="witness-item">
                  <div className="witness-item__head">
                    <span className={`witness-item__role${item.role === 'first' ? ' is-first' : ''}`}>
                      {item.role === 'first' ? '首发见证' : '联合见证'}
                    </span>
                    <span className="witness-item__industry">{item.event.industryName ?? item.event.industryId}</span>
                    <time dateTime={item.event.eventDate}>{item.event.eventDate.slice(0, 10)}</time>
                  </div>
                  <strong>{item.event.title}</strong>
                  <p>{item.event.summary}</p>
                  {item.quote ? (
                    <Link href={`/p/${item.postId}`} className="witness-item__quote">“{item.quote}”</Link>
                  ) : null}
                  <div className="witness-item__foot">
                    <span>{item.event.evidenceCount} 份证据 · {item.event.viewCount} 次查看</span>
                    {item.role === 'first' ? <b>+{item.witnessInfluence}</b> : null}
                    <Link href={`/feed?mode=industry&industryId=${encodeURIComponent(item.event.industryId)}`}>查看行业时间轴</Link>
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
