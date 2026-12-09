'use client'

import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Plus } from 'lucide-react'
import { fetchFeed } from '@/api/social'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { TAG_CATEGORIES, type TagCategory } from '@/data/presetTags'
import { POST_TYPES, type ClientPost, type FeedMode, type PostTagRef, type PostType } from '@/types/post'
import { EmptyState } from '@/components/EmptyState'
import { FeedPageSkeleton } from '@/components/skeletons/PageSkeletons'
import { Composer } from './Composer'
import { PageShell } from './PageShell'
import { PostList } from './PostList'

export function FeedPage() {
  const { user, loading: authLoading } = useAuth()
  const { m } = useLocale()
  const s = m.social
  const params = useSearchParams()

  const [mode, setMode] = useState<FeedMode>('discover')
  const [type, setType] = useState<PostType | 'all'>('all')
  const [posts, setPosts] = useState<ClientPost[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [composer, setComposer] = useState<{ open: boolean; type: PostType; claim: PostTagRef | null }>({
    open: false,
    type: 'note',
    claim: null,
  })

  // 名片里点「申请认证」会带 ?compose=tag_verify&cat=&tag= 跳过来
  useEffect(() => {
    const compose = params.get('compose') as PostType | null
    if (!compose || !POST_TYPES.includes(compose)) return
    const cat = params.get('cat') as TagCategory | null
    const tag = params.get('tag')
    setComposer({
      open: true,
      type: compose,
      claim: cat && TAG_CATEGORIES.includes(cat) && tag ? { category: cat, tag } : null,
    })
  }, [params])

  const load = useCallback(
    async (reset: boolean, nextCursor: string | null) => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetchFeed({ mode, type, cursor: reset ? null : nextCursor })
        setPosts((prev) => (reset ? res.posts : [...prev, ...res.posts]))
        setCursor(res.nextCursor)
      } catch (e) {
        setError(e instanceof Error ? e.message : s.common.loadFailed)
      } finally {
        setLoading(false)
      }
    },
    [mode, type, s.common.loadFailed],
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
  }, [authLoading, user, mode, type, load])

  const openComposer = () => {
    if (!user) {
      window.location.assign('/?auth=1')
      return
    }
    setComposer({ open: true, type: type === 'all' ? 'note' : type, claim: null })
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
          open={composer.open}
          initialType={composer.type}
          initialClaim={composer.claim}
          onClose={() => setComposer((c) => ({ ...c, open: false }))}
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
      <div className="s-chips" role="tablist">
        {(['all', ...POST_TYPES] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={type === t}
            className={`s-chip${type === t ? ' is-active' : ''}`}
            onClick={() => setType(t)}
          >
            {t === 'all' ? s.feed.allTypes : s.postTypes[t]}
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
