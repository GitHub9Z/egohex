'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { fetchPost, updatePostRemote } from '@/api/social'
import { PageShell } from './PageShell'
import { EmptyState } from '@/components/EmptyState'
import { useToast } from '@/components/Toast'
import type { ClientPost, PostFormat } from '@/types/post'

export function EditPostPage({ postId }: { postId: string }) {
  const router = useRouter()
  const { toast } = useToast()
  const [post, setPost] = useState<ClientPost | null>(null)
  const [body, setBody] = useState('')
  const [format, setFormat] = useState<PostFormat>('text')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void fetchPost(postId)
      .then((p) => {
        setPost(p)
        setBody(p.body)
        setFormat(p.format ?? 'text')
      })
      .catch((e) => setError(e instanceof Error ? e.message : '加载失败'))
  }, [postId])

  if (error) return <PageShell title="编辑博客"><EmptyState description={error} /></PageShell>
  if (!post) return <PageShell title="编辑博客"><EmptyState description="加载中…" /></PageShell>
  if (!post.viewer.isAuthor) return <PageShell title="编辑博客"><EmptyState description="只能编辑自己的博客" /></PageShell>

  const save = async () => {
    if (busy || !body.trim()) return
    setBusy(true)
    try {
      await updatePostRemote(post.id, { body, format, images: post.images, visibility: post.visibility })
      toast('已保存')
      router.replace(`/p/${post.id}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : '保存失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageShell title="编辑博客">
      <div className="s-card" style={{ padding: '0.9rem' }}>
        <div className="s-field">
          正文格式
          <div className="s-segment" role="radiogroup">
            {(['text', 'markdown', 'html'] as PostFormat[]).map((f) => (
              <button
                key={f}
                type="button"
                className={`s-chip${format === f ? ' is-active' : ''}`}
                onClick={() => setFormat(f)}
              >
                {f === 'text' ? '普通文本' : f === 'markdown' ? 'Markdown' : 'HTML'}
              </button>
            ))}
          </div>
        </div>
        <label className="s-field" style={{ marginTop: '0.75rem' }}>
          正文
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10} maxLength={8000} />
        </label>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.8rem' }}>
          <button type="button" className="s-btn s-btn--ghost" onClick={() => router.back()} disabled={busy}>
            取消
          </button>
          <button type="button" className="s-btn s-btn--primary" onClick={() => void save()} disabled={busy || !body.trim()}>
            {busy ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
    </PageShell>
  )
}
