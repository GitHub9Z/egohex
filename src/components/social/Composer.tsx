'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronRight, ImagePlus, Search, Sparkles, X } from 'lucide-react'
import { createPost, precheckPost, uploadImage, uploadVideo } from '@/api/social'
import { useLocale } from '@/context/LocaleContext'
import { useToast } from '@/components/Toast'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { track } from '@/lib/analytics'
import { GAME_TYPES, type ClientPost, type GameType, type PostFormat, type PostVisibility } from '@/types/post'
import { AutomationTaskDialog } from './AutomationTaskDialog'

type ComposerProps = {
  open: boolean
  onClose: () => void
  onCreated: (post: ClientPost) => void
  /** 从第三方 App 分享链接进入时预填到正文 */
  initialBody?: string
}

type Upload = { key: string; url?: string; preview: string; progress: number }

const MAX_IMAGES = 9

export function Composer({ open, onClose, onCreated, initialBody }: ComposerProps) {
  const { m } = useLocale()
  const s = m.social
  const { toast } = useToast()
  const c = s.composer
  const fileRef = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<'blog' | 'game' | 'find_people'>('blog')
  const [body, setBody] = useState('')
  const [gameType, setGameType] = useState<GameType>('turtle_soup')
  const [gameTopic, setGameTopic] = useState('')
  const [format, setFormat] = useState<PostFormat>('text')
  const [visibility, setVisibility] = useState<PostVisibility>('public')
  const [uploads, setUploads] = useState<Upload[]>([])
  const [video, setVideo] = useState<Upload | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [similarityWarning, setSimilarityWarning] = useState<{ score: number; postId?: string } | null>(null)
  const [taskOpen, setTaskOpen] = useState(false)
  const appliedInitialBody = useRef<string | null>(null)

  useEffect(() => {
    if (!open) {
      appliedInitialBody.current = null
      setSimilarityWarning(null)
      return
    }
    if (!initialBody || appliedInitialBody.current === initialBody) return
    appliedInitialBody.current = initialBody
    setKind('blog')
    setBody(initialBody)
  }, [open, initialBody])

  useBodyScrollLock(open)
  useEscapeKey(open && !submitting && !taskOpen, onClose)

  const showError = (message: string) => toast(message)

  if (!open && !taskOpen) return null

  const anyUploading = uploads.some((u) => !u.url) || Boolean(video && !video.url)
  const hasMedia = uploads.some((u) => Boolean(u.url)) || Boolean(video?.url)
  const canSubmit =
    kind === 'game' ||
    (kind === 'find_people' && Boolean(body.trim())) ||
    (kind === 'blog' && (Boolean(body.trim()) || hasMedia))

  const onFiles = async (files: FileList | null) => {
    if (!files) return
    if (!files.length) {
      showError('没有读取到文件，请重新选择')
      return
    }
    const picked = Array.from(files)
    for (const file of picked) {
      const isVideo = file.type.startsWith('video/') || /\.(mp4|m4v|mov|webm)$/i.test(file.name)
      if (isVideo) {
        if (video) {
          showError('只能上传一个视频')
          continue
        }
        if (file.size > 120 * 1024 * 1024) {
          showError('视频不能超过 120MB')
          continue
        }
        const key = crypto.randomUUID()
        const preview = URL.createObjectURL(file)
        setVideo({ key, preview, progress: 0 })
        try {
          const res = await uploadVideo(file, (progress) =>
            setVideo((cur) => (cur?.key === key ? { ...cur, progress } : cur)),
          )
          setVideo((cur) => (cur?.key === key ? { ...cur, url: res.url, progress: 100 } : cur))
        } catch (e) {
          const message = e instanceof Error ? e.message : c.failed
          setVideo(null)
          URL.revokeObjectURL(preview)
          showError(message)
        }
        continue
      }
      if (uploads.length >= MAX_IMAGES) {
        showError('最多上传 9 张图片')
        break
      }
      const key = crypto.randomUUID()
      const preview = URL.createObjectURL(file)
      setUploads((list) => [...list, { key, preview, progress: 0 }])
      try {
        const res = await uploadImage(file, 'post', (progress) =>
          setUploads((list) => list.map((u) => (u.key === key ? { ...u, progress } : u))),
        )
        setUploads((list) => list.map((u) => (u.key === key ? { ...u, url: res.url, progress: 100 } : u)))
      } catch (e) {
        setUploads((list) => list.filter((u) => u.key !== key))
        URL.revokeObjectURL(preview)
        showError(e instanceof Error ? e.message : c.failed)
      }
    }
  }

  const submit = async (force = false) => {
    if (kind === 'blog' && !body.trim() && !uploads.some((u) => u.url) && !video?.url) return showError(c.bodyEmpty)
    if (!force && kind === 'blog' && body.trim()) {
      try {
        const check = await precheckPost(body)
        if (check.level === 'high') {
          setSimilarityWarning({ score: check.similarity })
          return
        }
      } catch {
        // 预检失败不阻断发布，服务端会再校验一次
      }
    }
    setSubmitting(true)
    try {
      const post = await createPost(
        kind === 'game'
          ? { type: 'note', kind: 'game', visibility, game: { type: gameType, topic: gameTopic } }
          : kind === 'find_people'
            ? { type: 'note', kind: 'find_people', visibility, body, format: 'text' as const }
          : {
              type: 'note',
              kind: 'blog',
              visibility,
              body,
              format,
              images: uploads.map((u) => u.url).filter((x): x is string => Boolean(x)),
              ...(video?.url ? { video: { url: video.url } } : {}),
            },
      )
      track('post.create', { postId: post.id, kind })
      setBody('')
      setGameTopic('')
      setUploads([])
      setVideo(null)
      onCreated(post)
      onClose()
    } catch (e) {
      showError(e instanceof Error ? e.message : c.failed)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
    {open ? (
    <div className="composer-backdrop" onClick={() => !submitting && onClose()}>
      <div
        className="composer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="composer-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="composer__head">
          <h2 id="composer-title">{c.title}</h2>
          <button type="button" className="page-shell__back" onClick={onClose} aria-label={c.cancel}>
            <X size={18} aria-hidden />
          </button>
        </header>

        <div className="composer__body">
          <div className="s-field">
            {c.kind}
            <div className="s-segment" role="radiogroup">
              <button
                type="button"
                role="radio"
                aria-checked={kind === 'blog'}
                className={`s-chip${kind === 'blog' ? ' is-active' : ''}`}
                onClick={() => setKind('blog')}
              >
                {c.kindBlog}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={kind === 'find_people'}
                className={`s-chip${kind === 'find_people' ? ' is-active' : ''}`}
                onClick={() => setKind('find_people')}
              >
                <Search size={14} aria-hidden /> {c.kindFind}
              </button>
            </div>
          </div>

          {kind === 'find_people' ? (
            <>
              <label className="s-field">
                {c.findBody}
                <textarea
                  className="s-input"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={2000}
                  rows={6}
                  placeholder={c.findPlaceholder}
                  autoFocus
                />
              </label>
              <p className="composer__game-hint">
                <Search size={14} aria-hidden /> {c.findHint}
              </p>
            </>
          ) : kind === 'game' ? (
            <>
              <div className="s-field">
                {c.gameType}
                <div className="s-segment" role="radiogroup">
                  {GAME_TYPES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      role="radio"
                      aria-checked={gameType === g}
                      className={`s-chip${gameType === g ? ' is-active' : ''}`}
                      onClick={() => setGameType(g)}
                    >
                      {c.gameTypes[g]}
                    </button>
                  ))}
                </div>
              </div>
              <label className="s-field">
                {c.gameTopic}
                <input
                  className="s-input"
                  value={gameTopic}
                  onChange={(e) => setGameTopic(e.target.value)}
                  maxLength={80}
                  placeholder={c.gameTopicPlaceholder}
                />
              </label>
              <p className="composer__game-hint">
                <Sparkles size={14} aria-hidden /> {c.gameHint}
              </p>
            </>
          ) : (
            <>
          <button
            type="button"
            className="composer__ai-task"
            onClick={() => {
              track('composer.open_ai_task')
              setTaskOpen(true)
              onClose()
            }}
          >
            <span className="composer__ai-task-icon" aria-hidden>
              <Sparkles size={18} strokeWidth={2} />
            </span>
            <span className="composer__ai-task-copy">
              <strong>{c.aiTaskTitle}</strong>
              <small>{c.aiTaskLead}</small>
            </span>
            <span className="composer__ai-task-cta">
              {c.aiTaskCta}
              <ChevronRight size={16} aria-hidden />
            </span>
          </button>

          <label className="s-field">
            {c.body}
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={8000}
              rows={6}
              placeholder={c.bodyPlaceholder}
              autoFocus
            />
            
          </label>

          <div className="s-field">
            {c.mediaLabel}
            <div className="composer__uploads">
              {video ? (
                <div className="composer__thumb composer__thumb--video">
                  <video src={video.url ?? video.preview} playsInline preload="metadata" />
                  {!video.url ? (
                    <span className="composer__upload-progress">
                      {video.progress >= 100 ? '处理中…' : `${video.progress}%`}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className="composer__thumb-remove"
                    aria-label={c.removeMedia}
                    onClick={() => {
                      URL.revokeObjectURL(video.preview)
                      setVideo(null)
                    }}
                  >
                    ×
                  </button>
                </div>
              ) : null}
              {uploads.map((u) => (
                <div key={u.key} className="composer__thumb">
                  <img src={u.preview} alt="" style={{ opacity: u.url ? 1 : 0.5 }} />
                  {!u.url ? <span className="composer__upload-progress">{u.progress}%</span> : null}
                  <button
                    type="button"
                    className="composer__thumb-remove"
                    aria-label={c.removeMedia}
                    onClick={() => {
                      URL.revokeObjectURL(u.preview)
                      setUploads((list) => list.filter((x) => x.key !== u.key))
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
              {uploads.length < MAX_IMAGES || !video ? (
                <label className="composer__add">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    className="composer__file-input"
                    onClick={() => {
                      // 选择前重置，保证同一张图可以再次选择；回调里不再清空 FileList
                      if (fileRef.current) fileRef.current.value = ''
                    }}
                    onChange={(e) => void onFiles(e.target.files)}
                  />
                  <ImagePlus size={18} aria-hidden />
                  {anyUploading ? c.uploading : c.addMedia}
                </label>
              ) : null}
            </div>
          </div>

          <div className="s-field">
            {c.formatLabel}
            <div className="s-segment" role="radiogroup">
              {(['text', 'markdown', 'html'] as PostFormat[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={format === f}
                  className={`s-chip${format === f ? ' is-active' : ''}`}
                  onClick={() => setFormat(f)}
                >
                  {c.formats[f]}
                </button>
              ))}
            </div>
          </div>

            </>
          )}

          <div className="s-field">
            {c.visibility}
            <div className="s-segment" role="radiogroup">
              {(['public', 'friends'] as PostVisibility[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={visibility === v}
                  className={`s-chip${visibility === v ? ' is-active' : ''}`}
                  onClick={() => setVisibility(v)}
                >
                  {s.visibility[v]}
                </button>
              ))}
            </div>
          </div>

          {similarityWarning ? (
            <div className="composer__similarity" role="alert">
              <strong>检测到高度相似的已发布内容</strong>
              <p>
                相似度 {Math.round(similarityWarning.score * 100)}%。仍然可以发布，但本次倒计时增量只按一次点赞计算。
              </p>
              <div className="composer__similarity-actions">
                <button type="button" className="s-btn s-btn--ghost s-btn--sm" onClick={() => setSimilarityWarning(null)}>
                  返回修改
                </button>
                <button
                  type="button"
                  className="s-btn s-btn--dark s-btn--sm"
                  onClick={() => {
                    setSimilarityWarning(null)
                    void submit(true)
                  }}
                >
                  仍然发布
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <footer className="composer__foot">
          <button type="button" className="s-btn s-btn--ghost" onClick={onClose} disabled={submitting}>
            {c.cancel}
          </button>
          <button
            type="button"
            className="s-btn s-btn--primary"
            disabled={submitting || anyUploading || !canSubmit}
            onClick={() => void submit()}
          >
            {submitting ? (kind === 'game' ? c.gameGenerating : c.submitting) : kind === 'game' ? c.gameSubmit : c.submit}
          </button>
        </footer>
      </div>
    </div>
    ) : null}
    {taskOpen ? (
      <AutomationTaskDialog
        onClose={() => setTaskOpen(false)}
        onSaved={() => setTaskOpen(false)}
      />
    ) : null}
    </>
  )
}
