'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Feather, Loader2 } from 'lucide-react'
import { fetchFeed } from '@/api/social'
import { api } from '@/api/http'
import { fetchFollowingIndustries, setIndustryFollow } from '@/api/industry'
import { IndustryPulseCard } from '@/components/career/IndustryPulseCard'
import { IndustryTimeline } from '@/components/career/IndustryTimeline'
import { IndustryTrendChart } from '@/components/career/IndustryTrendChart'
import type { IndustryOverview } from '@/types/career'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import type { ClientPost, FeedMode } from '@/types/post'
import { EmptyState } from '@/components/EmptyState'
import { FeedPageSkeleton } from '@/components/skeletons/PageSkeletons'
import { Composer } from './Composer'
import { PageShell } from './PageShell'
import { PostList } from './PostList'
import { takePendingSharedLink } from '@/lib/sharedLink'

export function FeedPage() {
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const { m } = useLocale()
  const s = m.social

  const [mode, setMode] = useState<FeedMode>('discover')
  const [posts, setPosts] = useState<ClientPost[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [composerOpen, setComposerOpen] = useState(false)
  const [sharedDraft, setSharedDraft] = useState<string | null>(null)
  const [industryPulse, setIndustryPulse] = useState<IndustryOverview | null>(null)
  const [selectedIndustry, setSelectedIndustry] = useState('')
  const [industryOptions, setIndustryOptions] = useState<{ industryId: string; name: string; path: string[]; isMine: boolean }[]>([])
  const [followedIndustries, setFollowedIndustries] = useState<string[]>([])
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const pullStart = useRef<number | null>(null)
  const pullDistance = useRef(0)
  const modeTouched = useRef(false)
  const requestId = useRef(0)

  const load = useCallback(
    async (reset: boolean, nextCursor: string | null, silent = false) => {
      const id = ++requestId.current
      if (!silent) setLoading(true)
      setError(null)
      try {
        const res = await fetchFeed({ mode, cursor: reset ? null : nextCursor, industryId: selectedIndustry || undefined })
        if (id !== requestId.current) return
        setPosts((prev) => (reset ? res.posts : [...prev, ...res.posts]))
        setCursor(res.nextCursor)
      } catch (e) {
        if (id !== requestId.current) return
        setError(e instanceof Error ? e.message : s.common.loadFailed)
      } finally {
        if (id === requestId.current) setLoading(false)
      }
    },
    [mode, selectedIndustry, s.common.loadFailed],
  )

  useEffect(() => {
    if (authLoading) return
    if (mode !== 'discover' && !user) {
      modeTouched.current = false
      setMode('discover')
      setPosts([])
      setCursor(null)
      setLoading(false)
      return
    }
    // 切换「全部 / 关注」或类型时先清空并回到顶部，让切换有明确反馈
    setPosts([])
    setCursor(null)
    document.querySelector('.page-shell__scroll')?.scrollTo({ top: 0 })
    void load(true, null)
  }, [authLoading, user, mode, load])

  useEffect(() => {
    if (!user || modeTouched.current) return
    const requested = new URLSearchParams(window.location.search).get('mode')
    const requestedIndustry = new URLSearchParams(window.location.search).get('industryId')
    if (requestedIndustry) setSelectedIndustry(requestedIndustry)
    if (requested === 'following' || requested === 'discover') {
      setMode(requested)
      return
    }
    // 已登录用户默认进入本行业，手动切换后保留选择。
    setMode('industry')
  }, [user])

  useEffect(() => {
    if (mode !== 'industry' || !user) {
      setIndustryPulse(null)
      return
    }
    let cancelled = false
    const loadOverview = async () => {
      try {
        const data = await api<{ overview: IndustryOverview | null }>(
          `/api/career/industry-overview?t=${Date.now()}${selectedIndustry ? `&industryId=${encodeURIComponent(selectedIndustry)}` : ''}`,
        )
        if (!cancelled) setIndustryPulse(data.overview)
      } catch {
        if (!cancelled) setIndustryPulse((prev) => prev)
      }
    }
    void loadOverview()
    const tick = () => {
      if (document.visibilityState === 'visible') void loadOverview()
    }
    const timer = window.setInterval(tick, 15_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [mode, user, selectedIndustry])

  useEffect(() => {
    if (!user) return
    let active = true
    void api<{ industries: { industryId: string; name: string; path: string[]; isMine: boolean }[] }>('/api/career/industries')
      .then((data) => { if (active) setIndustryOptions(data.industries ?? []) })
      .catch(() => {})
    void fetchFollowingIndustries()
      .then((ids) => { if (active) setFollowedIndustries(ids) })
      .catch(() => {})
    return () => { active = false }
  }, [user])

  useEffect(() => {
    const scroller = document.querySelector('.page-shell__scroll')
    if (!(scroller instanceof HTMLElement)) return
    const onTouchStart = (e: TouchEvent) => {
      pullStart.current = !document.documentElement.classList.contains('egohex-scroll-lock')
        && scroller.scrollTop <= 0 && !refreshing && e.touches.length === 1
        ? e.touches[0]?.clientY ?? null : null
    }
    const onTouchMove = (e: TouchEvent) => {
      if (pullStart.current == null) return
      const dy = (e.touches[0]?.clientY ?? 0) - pullStart.current
      if (dy <= 0 || scroller.scrollTop > 0 || e.touches.length !== 1) {
        pullStart.current = null
        pullDistance.current = 0
        setPull(0)
        return
      }
      if (e.cancelable) e.preventDefault()
      const next = Math.min(76, dy * 0.45)
      pullDistance.current = next
      setPull(next)
    }
    const finish = async (event: TouchEvent) => {
      if (pullStart.current === null) return
      pullStart.current = null
      if (event.type === 'touchend' && pullDistance.current >= 46) {
        setRefreshing(true)
        setPull(44)
        await load(true, null, true)
      }
      pullDistance.current = 0
      setRefreshing(false)
      setPull(0)
    }
    scroller.addEventListener('touchstart', onTouchStart, { passive: true })
    scroller.addEventListener('touchmove', onTouchMove, { passive: false })
    scroller.addEventListener('touchend', finish)
    scroller.addEventListener('touchcancel', finish)
    return () => {
      scroller.removeEventListener('touchstart', onTouchStart)
      scroller.removeEventListener('touchmove', onTouchMove)
      scroller.removeEventListener('touchend', finish)
      scroller.removeEventListener('touchcancel', finish)
    }
  }, [load, refreshing])

  useEffect(() => {
    if (!user) return
    const onSharedLink = (event: Event) => {
      const url = (event as CustomEvent<{ url?: string }>).detail?.url
      if (!url) return
      setSharedDraft(url)
      setComposerOpen(true)
    }
    window.addEventListener('egohex:shared-link', onSharedLink)
    return () => window.removeEventListener('egohex:shared-link', onSharedLink)
  }, [user])

  useEffect(() => {
    if (!user) return
    const params = new URLSearchParams(window.location.search)
    const shared = takePendingSharedLink() ?? params.get('compose')
    if (!shared) return
    // ?compose=note 只是打开空白发布框；真正的分享链接才预填正文
    setSharedDraft(shared === 'note' || shared === '1' ? null : shared)
    setComposerOpen(true)
    params.delete('compose')
    const search = params.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${search ? `?${search}` : ''}`)
  }, [user])

  const openComposer = () => {
    if (!user) {
      requestSignIn({ onSuccess: () => setComposerOpen(true) })
      return
    }
    setSharedDraft(null)
    setComposerOpen(true)
  }

  const composeAction = (
    <button
      type="button"
      className="page-shell__icon-btn"
      onClick={openComposer}
      aria-label={s.feed.compose}
    >
      <Feather size={24} strokeWidth={1.9} aria-hidden />
      <span>{s.feed.compose}</span>
    </button>
  )

  return (
    <PageShell
      bleed
      active="feed"
      actions={composeAction}
      overlay={
        <Composer
          open={composerOpen}
          initialBody={sharedDraft ?? undefined}
          onClose={() => {
            setComposerOpen(false)
            setSharedDraft(null)
          }}
          onCreated={(post) => {
            setSharedDraft(null)
            setPosts((prev) => [post, ...prev])
          }}
        />
      }
    >
      {authLoading ? (
        <FeedPageSkeleton />
      ) : (
        <>
          <div
            className={`feed-pull${refreshing ? ' is-refreshing' : ''}`}
            style={{ height: refreshing ? 44 : pull }}
            aria-hidden={!pull && !refreshing}
          >
            <Loader2 size={18} className={refreshing ? 'feed-pull__spin' : ''} aria-hidden />
            <span>{refreshing ? '刷新中…' : pull >= 46 ? '松手刷新' : '下拉刷新'}</span>
          </div>
          <div className="feed-layout">
            <div className="feed-top">
              <div className="s-tabs" role="tablist">
                {(['industry', 'discover', 'following'] as FeedMode[]).map((md) => (
                  <button
                    key={md}
                    type="button"
                    role="tab"
                    aria-selected={mode === md}
                    className={`s-tab${mode === md ? ' is-active' : ''}`}
                    onClick={() => {
                      if ((md === 'industry' || md === 'following') && !user) {
                        requestSignIn({
                          onSuccess: () => {
                            modeTouched.current = true
                            setMode(md)
                          },
                        })
                        return
                      }
                      modeTouched.current = true
                      setMode(md)
                    }}
                  >
                    {md === 'industry' ? s.feed.industry : md === 'following' ? s.feed.following : s.feed.discover}
                  </button>
                ))}
              </div>
              <button type="button" className="feed-prompt" onClick={openComposer}>
                <Feather size={22} aria-hidden />
                <span>{s.composer.bodyPlaceholder}</span>
                <strong>{s.feed.compose}</strong>
              </button>
            </div>
            {mode === 'industry' && user ? (
              <div className="feed-industry-switch">
                <span>{selectedIndustry && selectedIndustry !== industryPulse?.industryId ? '浏览行业' : '我的行业'}</span>
                <select
                  value={selectedIndustry || industryPulse?.industryId || ''}
                  onChange={(e) => {
                    modeTouched.current = true
                    setSelectedIndustry(e.target.value)
                    setMode('industry')
                  }}
                  aria-label="切换行业"
                >
                  {selectedIndustry === '' && industryPulse ? (
                    <option value={industryPulse.industryId}>{industryPulse.industryName}（我的行业）</option>
                  ) : null}
                  {industryOptions.map((item) => (
                    <option key={item.industryId} value={item.industryId}>
                      {item.path.join(' / ')}{item.isMine ? '（我的行业）' : ''}
                    </option>
                  ))}
                </select>
                {(() => {
                  const current = selectedIndustry || industryPulse?.industryId || ''
                  const followed = followedIndustries.includes(current)
                  return current ? (
                    <button
                      type="button"
                      className={`feed-industry-follow${followed ? ' is-followed' : ''}`}
                      onClick={() => {
                        const next = !followed
                        setFollowedIndustries((list) => next ? [...new Set([...list, current])] : list.filter((x) => x !== current))
                        void setIndustryFollow(current, next)
                          .then((res) => {
                            if (res.followed !== next) {
                              setFollowedIndustries((list) => next ? list.filter((x) => x !== current) : [...new Set([...list, current])])
                            }
                          })
                          .catch(() => setFollowedIndustries((list) => next ? list.filter((x) => x !== current) : [...new Set([...list, current])]))
                      }}
                    >
                      {followed ? '已关注' : '关注行业'}
                    </button>
                  ) : null
                })()}
                <Link href="/following" className="feed-industry-followlist">关注列表</Link>
              </div>
            ) : null}
            {mode === 'industry' && industryPulse ? <IndustryPulseCard overview={industryPulse} /> : null}
            {mode === 'industry' && industryPulse ? (
              <>
                <IndustryTrendChart industryId={industryPulse.industryId} />
                <IndustryTimeline industryId={industryPulse.industryId} />
              </>
            ) : null}
            <div className="feed-stream">
              {(mode === 'following' || mode === 'industry') && !user && !authLoading ? (
                <EmptyState inCard description={mode === 'industry' ? s.feed.signInIndustry : s.feed.signInForFollowing}>
                  <button type="button" className="s-btn s-btn--primary" onClick={() => requestSignIn()}>
                    {s.common.signIn}
                  </button>
                </EmptyState>
              ) : (
                <PostList
                  posts={posts}
                  loading={loading}
                  error={error}
                  hasMore={Boolean(cursor)}
                  emptyText={mode === 'following' ? s.feed.emptyFollowing : mode === 'industry' ? s.feed.emptyIndustry : s.feed.empty}
                  onLoadMore={() => void load(!cursor, cursor)}
                  onChange={(p) => setPosts((list) => list.map((x) => (x.id === p.id ? p : x)))}
                  onDeleted={(id) => setPosts((list) => list.filter((x) => x.id !== id))}
                />
              )}
            </div>
          </div>
        </>
      )}
    </PageShell>
  )
}
