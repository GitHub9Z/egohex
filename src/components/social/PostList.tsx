'use client'

import { useEffect, useRef } from 'react'
import { useLocale } from '@/context/LocaleContext'
import type { ClientPost } from '@/types/post'
import { EmptyState } from '@/components/EmptyState'
import { FeedListSkeleton, PostListSkeleton } from '@/components/skeletons/PageSkeletons'
import { PostCard } from './PostCard'
import { usePostDialogs } from './usePostDialogs'

type PostListProps = {
  onDislike?: (post: ClientPost) => void
  posts: ClientPost[]
  loading: boolean
  error: string | null
  hasMore: boolean
  emptyText: string
  onLoadMore: () => void
  onChange: (post: ClientPost) => void
  onDeleted: (id: string) => void
}

export function PostList({ onDislike, posts, loading, error, hasMore, emptyText, onLoadMore, onChange, onDeleted }: PostListProps) {
  const { m } = useLocale()
  const dialogs = usePostDialogs(onChange)
  const sentinel = useRef<HTMLDivElement>(null)
  const loadingRef = useRef(loading)
  loadingRef.current = loading

  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasMore || error) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadingRef.current) onLoadMore()
      },
      { rootMargin: '240px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore, onLoadMore, error])
  return (
    <>
      {posts.length ? (
        <div className="post-list">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} onDislike={onDislike} openDialog={dialogs.open} onChange={onChange} onDeleted={onDeleted} />
          ))}
        </div>
      ) : !loading && !error ? (
        <EmptyState description={emptyText} />
      ) : null}
      {error ? (
        <p className="s-error" role="alert">
          {error}{' '}
          <button type="button" className="s-btn s-btn--ghost" disabled={loading} onClick={onLoadMore}>
            {m.social.common.retry}
          </button>
        </p>
      ) : null}
      {loading && !posts.length ? <FeedListSkeleton count={3} /> : null}
      {loading && posts.length > 0 ? <PostListSkeleton count={1} /> : null}
      {dialogs.dialog}
      {hasMore ? <div ref={sentinel} className="post-list__sentinel" aria-hidden /> : null}
    </>
  )
}
