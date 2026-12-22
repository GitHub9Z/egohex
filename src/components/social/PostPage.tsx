'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { addComment, deleteComment, fetchComments, fetchPost, fetchPostReaders, repostPost, setCommentLiked, type PostReader } from '@/api/social'
import { ArrowUp, Forward, Heart, Loader2, Mic } from 'lucide-react'
import { AvatarImage } from '@/components/AvatarImage'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { formatRelative } from '@/lib/socialFormat'
import type { ClientComment, ClientPost } from '@/types/post'
import { EmptyState } from '@/components/EmptyState'
import { PostDetailSkeleton } from '@/components/skeletons/PageSkeletons'
import { PageShell } from './PageShell'
import { RepostDialog } from './RepostDialog'
import { PostCard } from './PostCard'
import { GamePlayer } from '@/components/games/GamePlayer'
import { useToast } from '@/components/Toast'
import { api } from '@/api/http'
import { startVoiceRecording, type VoiceRecorder } from '@/lib/voiceRecorder'

export function PostPage({ postId }: { postId: string }) {
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const { locale, m } = useLocale()
  const s = m.social
  const router = useRouter()

  const [post, setPost] = useState<ClientPost | null>(null)
  const [loading, setLoading] = useState(true)
  const [comments, setComments] = useState<ClientComment[]>([])
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [replyTo, setReplyTo] = useState<ClientComment | null>(null)
  const [sending, setSending] = useState(false)
  const [commentError, setCommentError] = useState<string | null>(null)
  const [readers, setReaders] = useState<PostReader[]>([])
  const [voice, setVoice] = useState<'idle' | 'recording' | 'transcribing'>('idle')
  const [repostOpen, setRepostOpen] = useState(false)
  const [reposting, setReposting] = useState(false)
  const recorderRef = useRef<VoiceRecorder | null>(null)
  const commentBoxRef = useRef<HTMLDivElement>(null)
  const commentInputRef = useRef<HTMLTextAreaElement>(null)
  const { toast } = useToast()

  const focusCommentInput = useCallback(() => {
    const box = commentBoxRef.current
    const input = commentInputRef.current
    box?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    window.setTimeout(() => input?.focus({ preventScroll: true }), 120)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [p, list] = await Promise.all([fetchPost(postId), fetchComments(postId)])
      setPost(p)
      setComments(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : s.post.notFound)
    } finally {
      setLoading(false)
    }
  }, [postId, s.post.notFound])

  useEffect(() => {
    if (!authLoading) void load()
  }, [authLoading, load])

  useEffect(() => {
    if (loading || !post) return
    if (typeof window === 'undefined' || window.location.hash !== '#comment') return
    const t = window.setTimeout(() => focusCommentInput(), 80)
    return () => window.clearTimeout(t)
  }, [loading, post, focusCommentInput])

  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === '#comment') focusCommentInput()
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [focusCommentInput])

  useEffect(() => {
    if (!post?.viewer.isAuthor) {
      setReaders([])
      return
    }
    let active = true
    void fetchPostReaders(post.id)
      .then((list) => {
        if (active) setReaders(list)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [post?.id, post?.viewer.isAuthor])

  const voiceInput = async () => {
    if (voice === 'recording') {
      const recorder = recorderRef.current
      recorderRef.current = null
      if (!recorder) return
      setVoice('transcribing')
      try {
        const blob = await recorder.stop()
        const form = new FormData()
        form.append('file', blob, 'voice.wav')
        const res = await api<{ text: string }>('/api/asr/transcribe', { form })
        if (res.text.trim()) setDraft((prev) => (prev ? `${prev} ${res.text.trim()}` : res.text.trim()))
      } catch {
        /* 空识别或失败静默 */
      } finally {
        setVoice('idle')
      }
      return
    }
    if (voice !== 'idle') return
    try {
      recorderRef.current = await startVoiceRecording()
      setVoice('recording')
    } catch {
      setVoice('idle')
    }
  }

  const submitRepost = async (text: string) => {
    if (!post) return
    setReposting(true)
    try {
      const res = await repostPost(post.id, text)
      setRepostOpen(false)
      toast('已转发')
      router.push(`/p/${res.post.id}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : '转发失败')
    } finally {
      setReposting(false)
    }
  }

  const send = async () => {
    const body = draft.trim()
    if (!body || sending) return
    if (!user) {
      requestSignIn({ onSuccess: focusCommentInput })
      return
    }
    setSending(true)
    setCommentError(null)
    try {
      const c = await addComment(postId, body, replyTo?.id)
      setComments((list) => [...list, c])
      setDraft('')
      setReplyTo(null)
      setPost((p) => (p ? { ...p, commentCount: p.commentCount + 1 } : p))
    } catch (e) {
      setCommentError(e instanceof Error ? e.message : s.common.loadFailed)
    } finally {
      setSending(false)
    }
  }

  const likeComment = async (c: ClientComment) => {
    if (!user) {
      requestSignIn({ deferWelcome: true })
      return
    }
    try {
      const res = await setCommentLiked(postId, c.id)
      setComments((list) =>
        list.map((x) => (x.id === c.id ? { ...x, liked: res.liked, likeCount: res.likeCount } : x)),
      )
    } catch (e) {
      toast(e instanceof Error ? e.message : s.common.loadFailed)
    }
  }

  const remove = async (c: ClientComment) => {
    try {
      await deleteComment(postId, c.id)
      setComments((list) => list.filter((x) => x.id !== c.id))
      setPost((p) => (p ? { ...p, commentCount: Math.max(0, p.commentCount - 1) } : p))
    } catch (e) {
      setCommentError(e instanceof Error ? e.message : s.common.loadFailed)
    }
  }

  return (
    <PageShell
      paper
      title={post ? (post.kind === 'game' ? '小游戏' : post.kind === 'find_people' ? '找人' : s.postTypes[post.type]) : undefined}
      actions={post && !post.viewer.isAuthor ? (
        <button type="button" className="page-shell__icon-btn" aria-label="转发" onClick={() => setRepostOpen(true)}>
          <Forward size={19} strokeWidth={1.8} aria-hidden />
        </button>
      ) : undefined}
    >
      {error ? <p className="s-empty">{error}</p> : null}
      {loading ? <PostDetailSkeleton /> : null}
      {post ? (
        <>
          <PostCard
            post={post}
            full
            flat
            onChange={setPost}
            onDeleted={() => router.push('/feed')}
            onCommentClick={focusCommentInput}
          />
          {post.game ? <GamePlayer postId={post.id} game={post.game} /> : null}
          {post.viewer.isAuthor ? (
            <section className="comments" aria-label={s.post.readersTitle}>
              <h3>
                {s.post.readCount} {post.viewCount ?? 0} · {s.post.readersTitle} {readers.length}
              </h3>
              {readers.length ? (
                <ul className="readers">
                  {readers.map((r) => (
                    <li key={r.id} className="readers__item">
                      <Link href={`/u/${r.id}`} className="readers__who">
                        <AvatarImage src={r.image} alt="" className="readers__avatar" />
                        <span>{r.name}</span>
                      </Link>
                      <time className="readers__time">{formatRelative(r.readAt, locale, m)}</time>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState compact description={s.post.readersEmpty} />
              )}
            </section>
          ) : null}
          <section className="comments" aria-label={s.post.comments}>
            <h3>
              {s.post.comments} {post.commentCount ? `· ${post.commentCount}` : ''}
            </h3>
            {comments.length === 0 ? <EmptyState compact description={s.post.noComments} /> : null}
            {[...comments]
            .sort((a, b) => b.likeCount - a.likeCount || a.createdAt.localeCompare(b.createdAt))
            .map((c) => (
              <div key={c.id} className="comment">
                <Link href={`/u/${c.author.id}`}>
                  <AvatarImage src={c.author.image} alt="" className="comment__avatar" />
                </Link>
                <div className="comment__main">
                  <div className="comment__meta">
                    <Link href={`/u/${c.author.id}`} className="comment__name">
                      {c.author.name}
                    </Link>
                    <span>{formatRelative(c.createdAt, locale, m)}</span>
                  </div>
                  <p className="comment__body">
                    {c.replyTo ? <span className="comment__reply-to">{s.post.replyTo(c.replyTo.name)}：</span> : null}
                    {c.body}
                  </p>
                  <div className="comment__ops">
                    <button
                      type="button"
                      className={`comment__like${c.liked ? ' is-on' : ''}`}
                      aria-pressed={c.liked}
                      onClick={() => void likeComment(c)}
                    >
                      <Heart size={13} fill={c.liked ? 'currentColor' : 'none'} aria-hidden />
                      {c.likeCount || ''}
                    </button>
                    {user ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo(c)
                          focusCommentInput()
                        }}
                      >
                        {s.post.reply}
                      </button>
                    ) : null}
                    {c.canDelete ? (
                      <button type="button" onClick={() => void remove(c)}>
                        {s.post.delete}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}

            <div id="comment" ref={commentBoxRef} className="comment-box">
              {replyTo ? (
                <span className="comment-box__replying">
                  {s.post.replyTo(replyTo.author.name)}{' '}
                  <button type="button" className="s-btn s-btn--quiet s-btn--sm" onClick={() => setReplyTo(null)}>
                    {s.common.cancel}
                  </button>
                </span>
              ) : null}
              <div className="comment-box__row">
                <textarea
                  ref={commentInputRef}
                  className="s-input"
                  value={draft}
                  maxLength={500}
                  rows={2}
                  placeholder={s.post.commentPlaceholder}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      void send()
                    }
                  }}
                />
                <button
                  type="button"
                  className={`comment-box__voice${voice === 'recording' ? ' is-on' : ''}`}
                  disabled={voice === 'transcribing'}
                  aria-label="语音输入"
                  onClick={() => void voiceInput()}
                >
                  {voice === 'transcribing' ? <Loader2 size={16} className="feed-pull__spin" /> : <Mic size={17} />}
                </button>
                <button
                  type="button"
                  className="comment-box__send"
                  aria-label={s.post.send}
                  disabled={!draft.trim() || sending}
                  onClick={() => void send()}
                >
                  <ArrowUp size={18} strokeWidth={2.25} aria-hidden />
                </button>
              </div>
              {commentError ? <p className="s-error" role="alert">{commentError}</p> : null}
            </div>
          </section>
        </>
      ) : null}
      <RepostDialog open={repostOpen} busy={reposting} onClose={() => setRepostOpen(false)} onConfirm={(text) => void submitRepost(text)} />
    </PageShell>
  )
}
