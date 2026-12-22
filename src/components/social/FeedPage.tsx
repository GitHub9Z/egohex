'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Feather, Loader2 } from 'lucide-react'
import { industryNode, industrySubtreeIds } from '@/data/industryTaxonomy'
import { updateFeedPreferences, fetchFeed } from '@/api/social'
import { api } from '@/api/http'
import { IndustryPulseCard } from '@/components/career/IndustryPulseCard'
import { IndustryTimeline } from '@/components/career/IndustryTimeline'
import type { IndustryPickerOption } from '@/components/career/IndustryPickerSheet'
import type { IndustryOverview } from '@/types/career'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import type { ClientPost, FeedMode } from '@/types/post'
import { ConfirmPrompt } from '@/components/ConfirmPrompt'
import { useToast } from '@/components/Toast'
import { EmptyState } from '@/components/EmptyState'
import { FeedPageSkeleton } from '@/components/skeletons/PageSkeletons'
import { AgentTip } from './AgentTip'
import { Composer } from './Composer'
import { PageShell } from './PageShell'
import { PostList } from './PostList'
import { takeFeedScroll, type FeedScrollRestore } from '@/lib/feedScroll'
import { takePendingSharedLink } from '@/lib/sharedLink'

type IndustryOption = IndustryPickerOption & { isMine: boolean }

function readFeedQuery(): { mode: FeedMode | null; industryId: string } {
  if (typeof window === 'undefined') return { mode: null, industryId: '' }
  const params = new URLSearchParams(window.location.search)
  const mode = params.get('mode')
  const industryId = params.get('industryId') ?? ''
  if (mode === 'industry' || mode === 'discover' || mode === 'following') {
    return { mode, industryId }
  }
  return { mode: null, industryId }
}

function writeFeedQuery(mode: FeedMode, industryId: string) {
  const params = new URLSearchParams(window.location.search)
  params.set('mode', mode)
  if (mode === 'industry' && industryId) params.set('industryId', industryId)
  else params.delete('industryId')
  const search = params.toString()
  window.history.replaceState(null, '', `${window.location.pathname}${search ? `?${search}` : ''}`)
}

export function FeedPage() {
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const { m } = useLocale()
  const s = m.social
  const initialQuery = readFeedQuery()

  const [mode, setMode] = useState<FeedMode>(initialQuery.mode ?? 'discover')
  const [posts, setPosts] = useState<ClientPost[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [composerOpen, setComposerOpen] = useState(false)
  const [sharedDraft, setSharedDraft] = useState<string | null>(null)
  const [pulse, setPulse] = useState<{ key: string; overview: IndustryOverview | null } | null>(null)
  const [processing, setProcessing] = useState<string[]>([])
  const [industryRefresh, setIndustryRefresh] = useState(0)
  const [selectedIndustry, setSelectedIndustry] = useState(initialQuery.industryId)
  const pulseKey = JSON.stringify([user?.id, mode, selectedIndustry])
  const industryPulse = pulse?.key === pulseKey ? pulse.overview : null
  const [industryOptions, setIndustryOptions] = useState<IndustryOption[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [ready, setReady] = useState(false)
  const pullRef = useRef<HTMLDivElement>(null)
  const layoutRef = useRef<HTMLDivElement>(null)
  const modeTouched = useRef(Boolean(initialQuery.mode))
  const firstVisit = useRef(true)
  const pendingRestore = useRef<FeedScrollRestore | null>(null)
  const requestId = useRef(0)
  const { toast } = useToast()
  const [dislike, setDislike] = useState<{ id: string; options: string[]; selected: string[] }>()
  const [saving, setSaving] = useState(false)
  const openDislike = (post: ClientPost) => {
    const options = post.industryIds?.filter(id => id !== 'other' && industryNode(id)) ?? []
    const open = () => setDislike({ id: post.id, options, selected: options.slice(0, 1) })
    if (user) open()
    else requestSignIn({ onSuccess: open })
  }
  const confirmDislike = async () => {
    if (!dislike || saving || !user) return
    setSaving(true)
    try {
      const prefs = await updateFeedPreferences(dislike.selected, false, dislike.id)
      setDislike(undefined)
      const muted = new Set(prefs.industries.flatMap(industrySubtreeIds))
      const hidden = new Set(prefs.hiddenPosts)
      // Cancel an in-flight page that was queried with the previous preferences.
      requestId.current++
      setLoading(false)
      setPosts(list => list.filter(p => p.viewer.isAuthor || p.kind === 'find_people' ||
        (!p.industryIds?.some(id => muted.has(id)) && !hidden.has(p.id))))
      toast(dislike.selected.length ? '已屏蔽，可在设置的行业黑名单中恢复' : '已隐藏这篇博客')
    } catch (e) {
      toast(e instanceof Error ? e.message : '保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }


  const applyFeedScroll = useCallback((restore: FeedScrollRestore) => {
    const scroller = document.querySelector('.page-shell__scroll')
    if (!(scroller instanceof HTMLElement)) return false
    if (restore.postId) {
      const el = document.querySelector(`[data-post-id="${CSS.escape(restore.postId)}"]`)
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ block: 'start' })
        return true
      }
    }
    scroller.scrollTop = restore.top
    return Math.abs(scroller.scrollTop - restore.top) <= 4 || scroller.scrollHeight <= scroller.clientHeight + restore.top + 8
  }, [])

  const load = useCallback(
    async (reset: boolean, nextCursor: string | null, silent = false) => {
      const id = ++requestId.current
      if (!silent) setLoading(true)
      setError(null)
      try {
        const res = await fetchFeed({ mode, cursor: reset ? null : nextCursor, industryId: selectedIndustry || undefined })
        if (id !== requestId.current) return null
        setPosts(prev => reset ? res.posts : [...prev, ...res.posts.filter(row => !prev.some(p => p.id === row.id))])
        const pending = res.posts.filter(row => row.industryPending).map(row => row.id)
        if (pending.length) setProcessing(ids => pending.some(id => !ids.includes(id)) ? [...new Set([...ids, ...pending])] : ids)
        setCursor(res.nextCursor)
        return res
      } catch (e) {
        if (id !== requestId.current) return null
        setError(e instanceof Error ? e.message : s.common.loadFailed)
        return null
      } finally {
        if (id === requestId.current) setLoading(false)
      }
    },
    [mode, selectedIndustry, s.common.loadFailed],
  )

  useEffect(() => {
    const refresh = () => { if (mode === 'discover') void load(true, null, true) }
    window.addEventListener('egohex:restore-feed', refresh)
    return () => window.removeEventListener('egohex:restore-feed', refresh)
  }, [mode, load])

  useEffect(() => {
    pendingRestore.current = takeFeedScroll()
  }, [])

  useEffect(() => {
    const onIndustry = (event: Event) => {
      const industryId = (event as CustomEvent<{ industryId?: string }>).detail?.industryId
      if (!industryId) return
      const mine =
        industryOptions.find((item) => item.isMine)?.industryId ??
        (selectedIndustry ? '' : industryPulse?.industryId ?? '')
      const next = industryId === mine ? '' : industryId
      const open = () => {
        modeTouched.current = true
        pendingRestore.current = null
        setSelectedIndustry(next)
        setMode('industry')
        writeFeedQuery('industry', next)
      }
      if (user) open()
      else requestSignIn({ onSuccess: open })
    }
    window.addEventListener('egohex:feed-industry', onIndustry)
    return () => window.removeEventListener('egohex:feed-industry', onIndustry)
  }, [industryOptions, industryPulse?.industryId, selectedIndustry, user, requestSignIn])

  useEffect(() => {
    if (authLoading) return
    const arriving = firstVisit.current
    firstVisit.current = false
    if (!user) {
      modeTouched.current = false
      setMode('discover')
      setSelectedIndustry('')
      const { mode: requested } = readFeedQuery()
      const compose = new URLSearchParams(window.location.search).has('compose')
      // 保留深链直到登录完成。退出账号或取消时不能再次弹出登录框。
      if (arriving && (compose || requested === 'industry' || requested === 'following')) {
        requestSignIn({
          deferWelcome: true,
          onCancel: () => {
            const url = new URL(window.location.href)
            url.searchParams.delete('compose')
            window.history.replaceState(null, '', url)
            writeFeedQuery('discover', '')
          },
        })
      } else writeFeedQuery('discover', '')
      setReady(true)
      return
    }
    if (!modeTouched.current) {
      const { mode: requested, industryId } = readFeedQuery()
      if (industryId) setSelectedIndustry(industryId)
      // 已登录用户默认进入本行业；URL 里有 mode 时（含从详情返回）沿用原 tab
      const next = requested ?? 'industry'
      setMode(next)
      writeFeedQuery(next, next === 'industry' ? industryId : '')
      modeTouched.current = true
    }
    setReady(true)
  }, [authLoading, user, requestSignIn])

  useEffect(() => {
    if (authLoading || !ready) return
    if ((mode === 'industry' || mode === 'following') && !user) {
      setPosts([])
      setCursor(null)
      setLoading(false)
      return
    }
    const restore = pendingRestore.current
    setPosts([])
    setCursor(null)
    // 从详情返回时保留位置；手动切 tab 才回到顶部
    if (!restore) document.querySelector('.page-shell__scroll')?.scrollTo({ top: 0 })
    void (async () => {
      let page = await load(true, null)
      if (!restore || pendingRestore.current !== restore) return

      const waitFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      const settle = async () => {
        for (let i = 0; i < 12; i++) {
          await waitFrame()
          if (pendingRestore.current !== restore) return true
          if (applyFeedScroll(restore)) {
            pendingRestore.current = null
            return true
          }
        }
        return false
      }

      if (await settle()) return

      // 深滚动返回：继续翻页直到找到原帖，最多 8 页
      for (let pageNo = 0; pageNo < 8 && restore.postId && page?.nextCursor; pageNo++) {
        if (pendingRestore.current !== restore) return
        if (document.querySelector(`[data-post-id="${CSS.escape(restore.postId)}"]`)) {
          await settle()
          return
        }
        page = await load(false, page.nextCursor, true)
        if (await settle()) return
      }

      if (pendingRestore.current === restore) {
        applyFeedScroll({ top: restore.top })
        pendingRestore.current = null
      }
    })()
  }, [authLoading, ready, user, mode, load, applyFeedScroll])

  // 仅追踪本人的在途文章。深页只更新原位数据，不改变阅读位置或触发阅读计数。
  useEffect(() => {
    if (!user || !processing.length) return
    let stopped = false
    const timers = new Map<string, number>()
    const check = async (id: string, attempt: number) => {
      if (stopped) return
      if (document.visibilityState === 'visible') {
        try {
          const data = await api<{ pending: boolean; post?: ClientPost }>('/api/feed?processing=' + encodeURIComponent(id))
          if (stopped) return
          if (!data.pending) {
            setProcessing(ids => ids.filter(key => key !== id))
            setIndustryRefresh(n => n + 1)
            const post = data.post
            setPosts(prev => {
              if (!post || (mode !== 'following' && post.visibility !== 'public')) return prev.filter(p => p.id !== id)
              return prev.map(p => p.id === id ? { ...post, industryMatch: p.industryMatch } : p)
            })
            if (mode === 'industry' && (document.querySelector('.page-shell__scroll')?.scrollTop ?? 0) < 100) {
              void load(true, null, true)
            }
            return
          }
        } catch { /* transient failure */ }
        attempt++
      }
      if (!stopped && attempt < 10) timers.set(id, window.setTimeout(() => void check(id, attempt), Math.min(15000, 1200 * 2 ** attempt)))
    }
    for (const id of processing) timers.set(id, window.setTimeout(() => void check(id, 0), 1200))
    return () => {
      stopped = true
      timers.forEach(timer => window.clearTimeout(timer))
    }
  }, [user, processing, mode, load])

  useEffect(() => {
    if (mode !== 'industry' || !user) return
    let cancelled = false
    const loadOverview = async () => {
      try {
        const data = await api<{ overview: IndustryOverview | null }>(
          `/api/career/industry-overview?t=${Date.now()}${selectedIndustry ? `&industryId=${encodeURIComponent(selectedIndustry)}` : ''}`,
        )
        if (!cancelled) setPulse({ key: pulseKey, overview: data.overview })
      } catch {
        // 刷新失败时保留同一用户在当前行业看到的上一次数据。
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
  }, [mode, user, selectedIndustry, industryRefresh, pulseKey])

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
      setIndustryRefresh(n => n + 1)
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
  const parent = industryNode(industryNode(currentIndustry)?.parentId)

  const chooseMode = (next: FeedMode) => {
    modeTouched.current = true
    pendingRestore.current = null
    setMode(next)
    writeFeedQuery(next, next === 'industry' ? selectedIndustry : '')
  }

  const chooseIndustry = (industryId: string) => {
    const next = industryId === myIndustry ? '' : industryId
    modeTouched.current = true
    pendingRestore.current = null
    setSelectedIndustry(next)
    setMode('industry')
    writeFeedQuery('industry', next)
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
            if (post.industryPending) setProcessing(ids => [...new Set([...ids, post.id])])
            setSharedDraft(null)
            if (mode === 'industry') {
              void load(true, null, true)
              setIndustryRefresh(n => n + 1)
            } else if (mode === 'following' || post.visibility === 'public') {
              setPosts((prev) => [post, ...prev])
            }
          }}
        />
      }
    >
      {dislike && (
        <ConfirmPrompt open title={dislike.options.length ? '不再推荐哪些行业？' : '隐藏这篇博客？'}
          description={dislike.options.length ? <>
            选中的行业将从「全部」中屏蔽，可在设置里恢复。
            <span className="feed-mute-options">
              {dislike.options.map(id => (
                <label key={id}>
                  <input type="checkbox" checked={dislike.selected.includes(id)} disabled={saving}
                    onChange={event => setDislike({ ...dislike, selected: event.target.checked
                      ? [...dislike.selected,id] : dislike.selected.filter(item => item !== id) })} />
                  {industryNode(id)?.name}
                </label>
              ))}
            </span>
          </> : '这篇博客尚未标注行业，只会从「全部」中隐藏这一篇。'}
          actions={[{ label: saving ? '保存中…' : dislike.options.length ? '确认屏蔽' : '确认隐藏',
            disabled: saving || (!!dislike.options.length && !dislike.selected.length), tone: 'primary',
            onClick: () => void confirmDislike() }]}
          onClose={() => { if (!saving) setDislike(undefined) }} />
      )}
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
                          onSuccess: () => chooseMode(md),
                        })
                        return
                      }
                      chooseMode(md)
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
              <aside className="feed-aside">
                <IndustryPulseCard
                  overview={industryPulse}
                  industrySwitch={{
                    value: currentIndustry,
                    mine: myIndustry,
                    options: industryOptions,
                    onChange: chooseIndustry,
                  }}
                />
              </aside>
            ) : null}
            <div className="feed-stream">
              {mode === 'industry' && industryPulse ? (
                <IndustryTimeline key={industryPulse.industryId} industryId={industryPulse.industryId} currentMonths={industryPulse.months} refreshKey={industryRefresh} />
              ) : null}
              {user && !authLoading && <AgentTip key={user.id} userId={user.id} />}
              {(mode === 'following' || mode === 'industry') && !user && !authLoading ? (
                <EmptyState inCard description={mode === 'industry' ? s.feed.signInIndustry : s.feed.signInForFollowing}>
                  <button type="button" className="s-btn s-btn--primary" onClick={() => requestSignIn({ deferWelcome: true })}>
                    {s.common.signIn}
                  </button>
                </EmptyState>
              ) : (
                <PostList
                  posts={posts}
                  onDislike={mode === 'discover' ? openDislike : undefined}
                  loading={loading}
                  error={error}
                  hasMore={Boolean(cursor)}
                  emptyText={mode === 'following' ? s.feed.emptyFollowing : mode === 'industry' ? s.feed.emptyIndustry : s.feed.empty}
                  onLoadMore={() => void load(!cursor, cursor)}
                  onChange={(p) => setPosts((list) => list.map((x) => (x.id === p.id ? p : x)))}
                  onDeleted={(id) => {
                    setPosts((list) => list.filter((x) => x.id !== id))
                    if (mode === 'industry') setIndustryRefresh(n => n + 1)
                  }}
                />
              )}
              {mode === 'industry' && user && parent && !loading && !error &&
                posts.filter(post => post.industryMatch === 'content').length < 4 && (
                <button className="s-btn feed-parent" type="button" onClick={() => chooseIndustry(parent.id)}>
                  {s.feed.expandIndustry}{parent.name}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </PageShell>
  )
}
