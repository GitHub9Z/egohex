'use client'

import { useLocale } from '@/context/LocaleContext'
import type { ClientPost } from '@/types/post'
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
        <p className="s-empty s-card">{emptyText}</p>
      ) : null}
      {error ? (
        <p className="s-error" role="alert">
          {error}
        </p>
      ) : null}
      {loading ? <p className="s-empty">{s.feed.loading}</p> : null}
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
