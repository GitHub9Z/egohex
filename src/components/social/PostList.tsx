'use client'

import { useEffect, useRef } from 'react'
import type { ClientPost } from '@/types/post'
import { EmptyState } from '@/components/EmptyState'
import { FeedListSkeleton, PostListSkeleton } from '@/components/skeletons/PageSkeletons'
import { PostCard } from './PostCard'

type PostListProps = {
  posts: ClientPost[]
  loading: boolean
  error: string | null
  hasMore: boolean
  emptyText: string
  onLoadMore: () => void
  onChange: (post: ClientPost) => void
  onDeleted: (id: string) => void
}

export function PostList({ posts, loading, error, hasMore, emptyText, onLoadMore, onChange, onDeleted }: PostListProps) {
  const sentinel = useRef<HTMLDivElement>(null)
  const loadingRef = useRef(loading)
  loadingRef.current = loading

  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasMore) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadingRef.current) onLoadMore()
      },
      { rootMargin: '240px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore, onLoadMore])
  return (
    <>
      {posts.length ? (
        <div className="post-list">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} onChange={onChange} onDeleted={onDeleted} />
          ))}
        </div>
      ) : !loading && !error ? (
        <EmptyState description={emptyText} />
      ) : null}
      {error ? (
        <p className="s-error" role="alert">
          {error}
        </p>
      ) : null}
      {loading && !posts.length ? <FeedListSkeleton count={3} /> : null}
      {loading && posts.length > 0 ? <PostListSkeleton count={1} /> : null}
      {hasMore ? <div ref={sentinel} className="post-list__sentinel" aria-hidden /> : null}
    </>
  )
}
