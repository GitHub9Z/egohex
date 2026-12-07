'use client'

import { useLocale } from '@/context/LocaleContext'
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
  const { m } = useLocale()
  const s = m.social
  return (
    <>
      {posts.length ? (
        <div className="post-list">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} onChange={onChange} onDeleted={onDeleted} />
          ))}
        </div>
      ) : !loading && !error ? (
        <EmptyState inCard description={emptyText} />
      ) : null}
      {error ? (
        <p className="s-error" role="alert">
          {error}
        </p>
      ) : null}
      {loading && !posts.length ? <FeedListSkeleton count={3} /> : null}
      {loading && posts.length > 0 ? <PostListSkeleton count={1} /> : null}
      {hasMore && !loading ? (
        <div style={{ textAlign: 'center', marginTop: '1rem' }}>
          <button type="button" className="s-btn s-btn--ghost" onClick={onLoadMore}>
            {s.feed.loadMore}
          </button>
        </div>
      ) : null}
    </>
  )
}
