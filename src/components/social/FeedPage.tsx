'use client'

import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { fetchFeed } from '@/api/social'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import type { ClientPost, FeedMode } from '@/types/post'
import { EmptyState } from '@/components/EmptyState'
import { FeedPageSkeleton } from '@/components/skeletons/PageSkeletons'
import { Composer } from './Composer'
import { PageShell } from './PageShell'
import { PostList } from './PostList'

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

  const load = useCallback(
    async (reset: boolean, nextCursor: string | null) => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetchFeed({ mode, cursor: reset ? null : nextCursor })
        setPosts((prev) => (reset ? res.posts : [...prev, ...res.posts]))
        setCursor(res.nextCursor)
      } catch (e) {
        setError(e instanceof Error ? e.message : s.common.loadFailed)
      } finally {
        setLoading(false)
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

  const openComposer = () => {
    if (!user) {
      window.location.assign('/?auth=1')
      return
    }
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

  return (
    <PageShell
      bleed
      active="feed"
      actions={composeAction}
      overlay={
        <Composer
          open={composerOpen}
          onClose={() => setComposerOpen(false)}
          onCreated={(post) => setPosts((prev) => [post, ...prev])}
        />
      }
    >
      {authLoading ? (
        <FeedPageSkeleton />
      ) : (
        <>
      <div className="s-tabs" role="tablist">
        {(['discover', 'following'] as FeedMode[]).map((md) => (
          <button
            key={md}
            type="button"
            role="tab"
            aria-selected={mode === md}
            className={`s-tab${mode === md ? ' is-active' : ''}`}
            onClick={() => setMode(md)}
          >
            {md === 'following' ? s.feed.following : s.feed.discover}
          </button>
        ))}
      </div>
      {mode === 'following' && !user && !authLoading ? (
        <EmptyState inCard description={s.feed.signInForFollowing}>
          <a className="s-btn s-btn--primary" href="/?auth=1">
            {s.common.signIn}
          </a>
        </EmptyState>
      ) : (
        <PostList
          posts={posts}
          loading={loading}
          error={error}
          hasMore={Boolean(cursor)}
          emptyText={mode === 'following' ? s.feed.emptyFollowing : s.feed.empty}
          onLoadMore={() => void load(false, cursor)}
          onChange={(p) => setPosts((list) => list.map((x) => (x.id === p.id ? p : x)))}
          onDeleted={(id) => setPosts((list) => list.filter((x) => x.id !== id))}
        />
      )}
        </>
      )}
    </PageShell>
  )
}
