'use client'

import { useRef, useState } from 'react'
import { Film, Gamepad2, ImagePlus, Search, Sparkles, X } from 'lucide-react'
import { createPost, uploadImage, uploadVideo } from '@/api/social'
import { useLocale } from '@/context/LocaleContext'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { track } from '@/lib/analytics'
import { GAME_TYPES, type ClientPost, type GameType, type PostFormat, type PostVisibility } from '@/types/post'

type ComposerProps = {
  open: boolean
  onClose: () => void
  onCreated: (post: ClientPost) => void
}

type Upload = { key: string; url?: string; preview: string }

const MAX_IMAGES = 9

export function Composer({ open, onClose, onCreated }: ComposerProps) {
  const { m } = useLocale()
  const s = m.social
  const c = s.composer
  const fileRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<'blog' | 'game' | 'find_people'>('blog')
  const [body, setBody] = useState('')
  const [gameType, setGameType] = useState<GameType>('turtle_soup')
  const [gameTopic, setGameTopic] = useState('')
  const [entryFee, setEntryFee] = useState('10')
  const [format, setFormat] = useState<PostFormat>('text')
  const [visibility, setVisibility] = useState<PostVisibility>('public')
  const [uploads, setUploads] = useState<Upload[]>([])
  const [video, setVideo] = useState<Upload | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEscapeKey(open && !submitting, onClose)

  if (!open) return null

  const anyUploading = uploads.some((u) => !u.url) || Boolean(video && !video.url)

  const onFiles = async (files: FileList | null) => {
    if (!files) return
    const picked = Array.from(files).slice(0, MAX_IMAGES - uploads.length)
    if (fileRef.current) fileRef.current.value = ''
    for (const file of picked) {
      const key = crypto.randomUUID()
      const preview = URL.createObjectURL(file)
      setUploads((list) => [...list, { key, preview }])
      try {
        const res = await uploadImage(file, 'post')
        setUploads((list) => list.map((u) => (u.key === key ? { ...u, url: res.url } : u)))
      } catch (e) {
        setUploads((list) => list.filter((u) => u.key !== key))
        URL.revokeObjectURL(preview)
        setError(e instanceof Error ? e.message : c.failed)
      }
    }
  }

  const onVideoFile = async (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    if (videoRef.current) videoRef.current.value = ''
    if (file.size > 120 * 1024 * 1024) {
      setError('视频不能超过 120MB')
      return
    }
    const preview = URL.createObjectURL(file)
    const item: Upload = { key: crypto.randomUUID(), preview }
    setVideo(item)
    try {
      const res = await uploadVideo(file)
      setVideo((cur) => (cur?.key === item.key ? { ...cur, url: res.url } : cur))
    } catch (e) {
      URL.revokeObjectURL(preview)
      setVideo(null)
      setError(e instanceof Error ? e.message : c.failed)
    }
  }

  const submit = async () => {
    setError(null)
    if (kind === 'blog' && !body.trim() && !uploads.some((u) => u.url) && !video?.url) return setError(c.bodyEmpty)
    setSubmitting(true)
    try {
      const post = await createPost(
        kind === 'game'
          ? { type: 'note', kind: 'game', visibility, game: { type: gameType, topic: gameTopic, entryFee: Number(entryFee) || 0 } }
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
      setError(e instanceof Error ? e.message : c.failed)
    } finally {
      setSubmitting(false)
    }
  }

  return (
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
                aria-checked={kind === 'game'}
                className={`s-chip${kind === 'game' ? ' is-active' : ''}`}
                onClick={() => setKind('game')}
              >
                <Gamepad2 size={14} aria-hidden /> {c.kindGame}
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
              <label className="s-field">
                {c.gameEntryFee}
                <input
                  className="s-input"
                  type="number"
                  min={0}
                  max={1000}
                  step={1}
                  value={entryFee}
                  onChange={(e) => setEntryFee(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder={c.gameEntryFeePlaceholder}
                />
                <small className="composer__game-fee-note">{c.gameEntryFeeHint}</small>
              </label>
              <p className="composer__game-hint">
                <Sparkles size={14} aria-hidden /> {c.gameHint}
              </p>
            </>
          ) : (
            <>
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
            {c.images}
            <div className="composer__uploads">
              {uploads.map((u) => (
                <div key={u.key} className="composer__thumb">
                  <img src={u.preview} alt="" style={{ opacity: u.url ? 1 : 0.45 }} />
                  {u.url ? (
                    <button
                      type="button"
                      className="composer__thumb-remove"
                      aria-label={c.removeImage}
                      onClick={() => {
                        URL.revokeObjectURL(u.preview)
                        setUploads((list) => list.filter((x) => x.key !== u.key))
                      }}
                    >
                      ×
                    </button>
                  ) : null}
                </div>
              ))}
              {uploads.length < MAX_IMAGES ? (
                <button type="button" className="composer__add" onClick={() => fileRef.current?.click()}>
                  <ImagePlus size={18} aria-hidden />
                  {anyUploading ? c.uploading : c.addImage}
                </button>
              ) : null}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => void onFiles(e.target.files)}
            />
          </div>

          <div className="s-field">
            {c.videoLabel}
            {video ? (
              <div className="composer__video">
                <video src={video.url ?? video.preview} controls playsInline preload="metadata" />
                <button
                  type="button"
                  className="composer__thumb-remove"
                  aria-label={c.removeVideo}
                  onClick={() => {
                    URL.revokeObjectURL(video.preview)
                    setVideo(null)
                  }}
                >
                  ×
                </button>
                {!video.url ? <span>{c.uploading}</span> : null}
              </div>
            ) : (
              <button type="button" className="composer__add" onClick={() => videoRef.current?.click()}>
                <Film size={18} aria-hidden /> {c.addVideo}
              </button>
            )}
            <input
              ref={videoRef}
              type="file"
              accept="video/mp4,video/webm"
              className="sr-only"
              onChange={(e) => void onVideoFile(e.target.files)}
            />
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

          {error ? <p className="s-error" role="alert">{error}</p> : null}
        </div>

        <footer className="composer__foot">
          <button type="button" className="s-btn s-btn--ghost" onClick={onClose} disabled={submitting}>
            {c.cancel}
          </button>
          <button
            type="button"
            className="s-btn s-btn--primary"
            disabled={submitting || (kind !== 'game' && (anyUploading || !body.trim()))}
            onClick={() => void submit()}
          >
            {submitting ? (kind === 'game' ? c.gameGenerating : c.submitting) : kind === 'game' ? c.gameSubmit : c.submit}
          </button>
        </footer>
      </div>
    </div>
  )
}
