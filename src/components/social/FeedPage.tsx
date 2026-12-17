'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Feather, Loader2 } from 'lucide-react'
import { fetchFeed } from '@/api/social'
import { api } from '@/api/http'
import { IndustryPulseCard } from '@/components/career/IndustryPulseCard'
import { IndustryTimeline } from '@/components/career/IndustryTimeline'
import type { IndustryPickerOption } from '@/components/career/IndustryPickerSheet'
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

type IndustryOption = IndustryPickerOption & { isMine: boolean }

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
  const [industryOptions, setIndustryOptions] = useState<IndustryOption[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const pullRef = useRef<HTMLDivElement>(null)
  const layoutRef = useRef<HTMLDivElement>(null)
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
    void api<{ industries: IndustryOption[] }>('/api/career/industries')
      .then((data) => { if (active) setIndustryOptions(data.industries ?? []) })
      .catch(() => {})
    return () => { active = false }
  }, [user])

  // 下拉过程只改 transform，不触发 React 渲染，避免整条信息流每帧重排
  useEffect(() => {
    const scroller = document.querySelector('.page-shell__scroll')
    const indicator = pullRef.current
    const layout = layoutRef.current
    if (!(scroller instanceof HTMLElement) || !indicator || !layout) return
    const PULL_MAX = 110
    const PULL_TRIGGER = 46
    const PULL_HOLD = 44
    let start: number | null = null
    let distance = 0
    let busy = false
    let frame = 0
    const paint = (d: number, animate: boolean) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const transition = animate ? 'transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 200ms ease' : 'none'
        indicator.style.transition = transition
        layout.style.transition = transition
        indicator.style.transform = `translate3d(0, ${d - PULL_HOLD}px, 0)`
        indicator.style.opacity = String(Math.min(1, d / PULL_TRIGGER))
        // 静止时清掉 transform，否则内容里的 position: fixed 元素会以它为参照
        layout.style.transform = d ? `translate3d(0, ${d}px, 0)` : ''
        const icon = indicator.querySelector('svg')
        if (icon) icon.style.transform = d && !busy ? `rotate(${d * 5}deg)` : ''
        indicator.classList.toggle('is-armed', !busy && d >= PULL_TRIGGER)
      })
    }
    const onTouchStart = (e: TouchEvent) => {
      start = !busy && !document.documentElement.classList.contains('egohex-scroll-lock')
        && scroller.scrollTop <= 0 && e.touches.length === 1
        ? e.touches[0]?.clientY ?? null : null
    }
    const onTouchMove = (e: TouchEvent) => {
      if (start == null) return
      const dy = (e.touches[0]?.clientY ?? 0) - start
      if (dy <= 0 || scroller.scrollTop > 0 || e.touches.length !== 1) {
        start = null
        if (distance) paint(0, false)
        distance = 0
        return
      }
      if (e.cancelable) e.preventDefault()
      distance = PULL_MAX * (1 - Math.exp(-dy / 200))
      paint(distance, false)
    }
    const finish = async (event: TouchEvent) => {
      if (start === null) return
      start = null
      const trigger = event.type === 'touchend' && distance >= PULL_TRIGGER
      distance = 0
      if (!trigger) {
        paint(0, true)
        return
      }
      busy = true
      setRefreshing(true)
      paint(PULL_HOLD, true)
      await Promise.all([load(true, null, true), new Promise((resolve) => setTimeout(resolve, 450))])
      busy = false
      setRefreshing(false)
      paint(0, true)
    }
    scroller.addEventListener('touchstart', onTouchStart, { passive: true })
    scroller.addEventListener('touchmove', onTouchMove, { passive: false })
    scroller.addEventListener('touchend', finish)
    scroller.addEventListener('touchcancel', finish)
    return () => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener('touchstart', onTouchStart)
      scroller.removeEventListener('touchmove', onTouchMove)
      scroller.removeEventListener('touchend', finish)
      scroller.removeEventListener('touchcancel', finish)
    }
  }, [load, authLoading])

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

  const myIndustry = industryOptions.find((item) => item.isMine)?.industryId ?? (selectedIndustry ? '' : industryPulse?.industryId ?? '')
  const currentIndustry = selectedIndustry || industryPulse?.industryId || ''

  const chooseIndustry = (industryId: string) => {
    modeTouched.current = true
    const next = industryId === myIndustry ? '' : industryId
    setSelectedIndustry(next)
    setMode('industry')
    const params = new URLSearchParams(window.location.search)
    params.set('mode', 'industry')
    if (next) params.set('industryId', next)
    else params.delete('industryId')
    window.history.replaceState(null, '', `${window.location.pathname}?${params}`)
  }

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
          <div ref={pullRef} className={`feed-pull${refreshing ? ' is-refreshing' : ''}`} aria-hidden={!refreshing}>
            <Loader2 size={18} className={refreshing ? 'feed-pull__spin' : undefined} aria-hidden />
            {refreshing ? (
              <span>刷新中…</span>
            ) : (
              <>
                <span className="feed-pull__idle">下拉刷新</span>
                <span className="feed-pull__armed">松手刷新</span>
              </>
            )}
          </div>
          <div ref={layoutRef} className="feed-layout">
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
            {mode === 'industry' && industryPulse ? (
              <>
                <IndustryPulseCard
                  overview={industryPulse}
                  industrySwitch={{
                    value: currentIndustry,
                    mine: myIndustry,
                    options: industryOptions,
                    onChange: chooseIndustry,
                  }}
                />
                <IndustryTimeline industryId={industryPulse.industryId} currentMonths={industryPulse.months} />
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
