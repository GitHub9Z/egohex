'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Plus } from 'lucide-react'
import { fetchFeed } from '@/api/social'
import { api } from '@/api/http'
import { IndustryPulseCard } from '@/components/career/IndustryPulseCard'
import type { IndustryOverview } from '@/types/career'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import type { ClientPost, FeedMode } from '@/types/post'
import { EmptyState } from '@/components/EmptyState'
import { FeedPageSkeleton } from '@/components/skeletons/PageSkeletons'
import { PhoneAuthPanel } from '@/components/PhoneAuthPanel'
import { Composer } from './Composer'
import { PageShell } from './PageShell'
import { PostList } from './PostList'
import { takePendingSharedLink } from '@/lib/sharedLink'

export function FeedPage() {
  const { user, loading: authLoading } = useAuth()
  const { m } = useLocale()
  const s = m.social

  const [mode, setMode] = useState<FeedMode>('discover')
  const [posts, setPosts] = useState<ClientPost[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [composerOpen, setComposerOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [authIntent, setAuthIntent] = useState<FeedMode | null>(null)
  const [sharedDraft, setSharedDraft] = useState<string | null>(null)
  const [industryPulse, setIndustryPulse] = useState<IndustryOverview | null>(null)
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const pullStart = useRef<number | null>(null)
  const pullDistance = useRef(0)
  const modeTouched = useRef(false)

  const load = useCallback(
    async (reset: boolean, nextCursor: string | null, silent = false) => {
      if (!silent) setLoading(true)
      setError(null)
      try {
        const res = await fetchFeed({ mode, cursor: reset ? null : nextCursor })
        setPosts((prev) => (reset ? res.posts : [...prev, ...res.posts]))
        setCursor(res.nextCursor)
      } catch (e) {
        setError(e instanceof Error ? e.message : s.common.loadFailed)
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [mode, s.common.loadFailed],
  )

  useEffect(() => {
    if (authLoading) return
    if (mode === 'following' && !user) {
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
    if (!user || !authOpen || !authIntent) return
    setMode(authIntent)
    setAuthIntent(null)
    setAuthOpen(false)
  }, [user, authOpen, authIntent])

  useEffect(() => {
    if (!user || modeTouched.current) return
    const requested = new URLSearchParams(window.location.search).get('mode')
    if (requested === 'industry') {
      setMode('industry')
      return
    }
    // 登录用户默认先看本行业；没有行业内容时服务端会回退到公开内容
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
          `/api/career/industry-overview?t=${Date.now()}`,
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
  }, [mode, user])

  useEffect(() => {
    const scroller = document.querySelector('.page-shell__scroll')
    if (!(scroller instanceof HTMLElement)) return
    const onTouchStart = (e: TouchEvent) => {
      if (scroller.scrollTop <= 0 && !refreshing) pullStart.current = e.touches[0]?.clientY ?? null
    }
    const onTouchMove = (e: TouchEvent) => {
      if (pullStart.current == null) return
      const dy = (e.touches[0]?.clientY ?? 0) - pullStart.current
      if (dy <= 0) return
      if (e.cancelable) e.preventDefault()
      const next = Math.min(76, dy * 0.45)
      pullDistance.current = next
      setPull(next)
    }
    const finish = async () => {
      pullStart.current = null
      if (pullDistance.current >= 46) {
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
      window.location.assign('/?auth=1')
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
      <Plus size={20} strokeWidth={1.5} aria-hidden />
    </button>
  )

  const listedPosts =
    mode === 'industry' && industryPulse
      ? posts.filter((post) => post.industryIds?.includes(industryPulse.industryId))
      : posts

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
                setAuthIntent(md)
                setAuthOpen(true)
                return
              }
              modeTouched.current = true
              setMode(md)
            }}
          >
            {md === 'industry' ? '本行业' : md === 'following' ? s.feed.following : s.feed.discover}
          </button>
        ))}
      </div>
      {mode === 'industry' && industryPulse ? <IndustryPulseCard overview={industryPulse} /> : null}
      {(mode === 'following' || mode === 'industry') && !user && !authLoading ? (
        <EmptyState inCard description={mode === 'industry' ? '登录后查看本行业内容' : s.feed.signInForFollowing}>
          <a className="s-btn s-btn--primary" href="/?auth=1">
            {s.common.signIn}
          </a>
        </EmptyState>
      ) : (
        <PostList
          posts={listedPosts}
          loading={loading}
          error={error}
          hasMore={Boolean(cursor)}
          emptyText={mode === 'following' ? s.feed.emptyFollowing : mode === 'industry' ? '本行业暂时还没有内容，去「全部」看看' : s.feed.empty}
          onLoadMore={() => void load(false, cursor)}
          onChange={(p) => setPosts((list) => list.map((x) => (x.id === p.id ? p : x)))}
          onDeleted={(id) => setPosts((list) => list.filter((x) => x.id !== id))}
        />
      )}
        </>
      )}
      <PhoneAuthPanel
        open={authOpen}
        onLoggedIn={() => {
          if (authIntent) {
            modeTouched.current = true
            setMode(authIntent)
            setAuthIntent(null)
          }
        }}
        onClose={() => {
          setAuthOpen(false)
          setAuthIntent(null)
        }}
      />
    </PageShell>
  )
}
