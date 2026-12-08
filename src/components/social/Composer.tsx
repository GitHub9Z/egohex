'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ImagePlus, X } from 'lucide-react'
import { createPost, uploadImage } from '@/api/social'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { TAG_CATEGORIES, type TagCategory } from '@/data/presetTags'
import { syncTagMeta, tagValueGain, verifiedTagLevel } from '@/lib/tagMeta'
import { loadUserCardAsync } from '@/lib/userCard'
import { track } from '@/lib/analytics'
import { TAG_LEVEL_MAX, tagMetaKey, type TagItemLevel } from '@/types/tagMeta'
import { TagLevelMark } from '@/components/TagLevelMark'
import {
  POST_TYPES,
  type ClientPost,
  type PostTagRef,
  type PostType,
  type PostVisibility,
  type ServiceMode,
} from '@/types/post'
import type { UserCard } from '@/types/userCard'

type ComposerProps = {
  open: boolean
  onClose: () => void
  onCreated: (post: ClientPost) => void
  initialType?: PostType
  initialClaim?: PostTagRef | null
}

type Upload = { key: string; url?: string; preview: string }

const MAX_IMAGES = 9

export function Composer({ open, onClose, onCreated, initialType = 'note', initialClaim = null }: ComposerProps) {
  const { user } = useAuth()
  const { locale, m } = useLocale()
  const s = m.social
  const c = s.composer
  const fileRef = useRef<HTMLInputElement>(null)

  const [type, setType] = useState<PostType>(initialType)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [visibility, setVisibility] = useState<PostVisibility>('public')
  const [uploads, setUploads] = useState<Upload[]>([])
  const [tags, setTags] = useState<string[]>([])
  const [tagDraft, setTagDraft] = useState('')
  const [claimKey, setClaimKey] = useState<string>('')
  const [card, setCard] = useState<UserCard | null>(null)
  const [priceMin, setPriceMin] = useState('')
  const [priceMax, setPriceMax] = useState('')
  const [unit, setUnit] = useState('')
  const [mode, setMode] = useState<ServiceMode>('online')
  const [city, setCity] = useState('')
  const [deadline, setDeadline] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEscapeKey(open && !submitting, onClose)

  useEffect(() => {
    if (!open) return
    setType(initialType)
    setClaimKey(initialClaim ? tagMetaKey(initialClaim.category, initialClaim.tag) : '')
    setError(null)
  }, [open, initialType, initialClaim])

  useEffect(() => {
    if (!open || !user) return
    let active = true
    void loadUserCardAsync(user, locale).then((cardData) => {
      if (active) setCard(cardData)
    })
    return () => {
      active = false
    }
  }, [open, user, locale])

  const claimOptions = useMemo(() => {
    if (!card) return []
    const meta = syncTagMeta(card.tagGroups, card.tagMeta)
    return TAG_CATEGORIES.flatMap((category) =>
      card.tagGroups[category].map((tag) => {
        const key = tagMetaKey(category, tag)
        const level = (meta[key]?.level ?? 1) as TagItemLevel
        return { key, category, tag, level }
      }),
    )
  }, [card])

  const selectedClaim = claimOptions.find((o) => o.key === claimKey) ?? null

  const claimGain = useMemo(() => {
    if (!card || !selectedClaim || selectedClaim.level >= TAG_LEVEL_MAX) return 0
    const before = syncTagMeta(card.tagGroups, card.tagMeta)
    const after = {
      ...before,
      [selectedClaim.key]: verifiedTagLevel(selectedClaim.level + 1, 'preview'),
    }
    return tagValueGain(before, after)
  }, [card, selectedClaim])
  const isService = type === 'service_offer' || type === 'service_request'
  const anyUploading = uploads.some((u) => !u.url)

  if (!open) return null

  const reset = () => {
    for (const u of uploads) URL.revokeObjectURL(u.preview)
    setTitle('')
    setBody('')
    setUploads([])
    setTags([])
    setPriceMin('')
    setPriceMax('')
    setUnit('')
    setCity('')
    setDeadline('')
  }

  const onFiles = async (files: FileList | null) => {
    if (!files) return
    const room = MAX_IMAGES - uploads.length
    const picked = Array.from(files).slice(0, room)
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

  const addTag = () => {
    const t = tagDraft.trim()
    if (!t || tags.includes(t) || tags.length >= 5) return
    setTags([...tags, t.slice(0, 12)])
    setTagDraft('')
  }

  const submit = async () => {
    setError(null)
    if (type === 'tag_verify') {
      if (!selectedClaim) return setError(c.claimPick)
      if (body.trim().length < 30) return setError(c.bodyTooShort)
    }
    setSubmitting(true)
    try {
      const post = await createPost({
        type,
        visibility,
        title: title.trim() || undefined,
        body,
        images: uploads.map((u) => u.url).filter((x): x is string => Boolean(x)),
        tags: tags.map((tag) => ({ category: 'skill' as TagCategory, tag })),
        ...(selectedClaim ? { claim: { category: selectedClaim.category, tag: selectedClaim.tag } } : {}),
        ...(isService
          ? {
              service: {
                mode,
                ...(priceMin ? { priceMin: Number(priceMin) } : {}),
                ...(priceMax ? { priceMax: Number(priceMax) } : {}),
                ...(unit.trim() ? { unit: unit.trim() } : {}),
                ...(city.trim() ? { city: city.trim() } : {}),
                ...(type === 'service_request' && deadline ? { deadline } : {}),
              },
            }
          : {}),
      })
      track('post.create', { postType: type, postId: post.id })
      reset()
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
          <div className="composer__types" role="radiogroup" aria-label={c.chooseType}>
            {POST_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={type === t}
                className={`composer__type${type === t ? ' is-active' : ''}`}
                onClick={() => setType(t)}
              >
                <strong>{s.postTypes[t]}</strong>
                <span>{s.postTypeHints[t]}</span>
              </button>
            ))}
          </div>

          {type === 'tag_verify' ? (
            <label className="s-field">
              {c.claimTag}
              {claimOptions.length ? (
                <select value={claimKey} onChange={(e) => setClaimKey(e.target.value)}>
                  <option value="">{c.claimPick}</option>
                  {claimOptions.map((o) => (
                    <option key={o.key} value={o.key} disabled={o.level >= TAG_LEVEL_MAX}>
                      {m.tagCategories[o.category]} · {o.tag}
                      {o.level >= TAG_LEVEL_MAX ? ` · ${c.claimMax}` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="s-field__hint">{c.claimNoTags}</span>
              )}
              {selectedClaim && selectedClaim.level < TAG_LEVEL_MAX ? (
                <span className="s-field__hint claim-tip">
                  <TagLevelMark level={selectedClaim.level as TagItemLevel} />
                  <ArrowRight size={12} strokeWidth={1.75} aria-hidden />
                  <TagLevelMark level={(selectedClaim.level + 1) as TagItemLevel} />
                  {claimGain > 0 ? <span>{c.claimGain(claimGain)}</span> : null}
                </span>
              ) : null}
            </label>
          ) : null}

          {type !== 'tag_verify' ? (
            <label className="s-field">
              {type === 'service_offer' ? c.serviceTitle : type === 'service_request' ? c.requestTitle : c.titleLabel}
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={c.titlePlaceholder} />
            </label>
          ) : null}

          <label className="s-field">
            {type === 'tag_verify' ? c.evidenceLabel : c.body}
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={5000}
              rows={type === 'note' ? 5 : 4}
              placeholder={type === 'tag_verify' ? c.evidencePlaceholder : c.bodyPlaceholder}
            />
          </label>

          {isService ? (
            <>
              <div className="s-row">
                <label className="s-field">
                  {c.priceMin}
                  <input inputMode="numeric" value={priceMin} onChange={(e) => setPriceMin(e.target.value.replace(/\D/g, ''))} />
                </label>
                <label className="s-field">
                  {c.priceMax}
                  <input inputMode="numeric" value={priceMax} onChange={(e) => setPriceMax(e.target.value.replace(/\D/g, ''))} />
                </label>
              </div>
              <label className="s-field">
                {c.priceUnit}
                <input value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={12} placeholder={c.priceUnitPlaceholder} />
              </label>
              <div className="s-field">
                {c.mode}
                <div className="s-segment" role="radiogroup">
                  {(['online', 'offline', 'both'] as ServiceMode[]).map((md) => (
                    <button
                      key={md}
                      type="button"
                      role="radio"
                      aria-checked={mode === md}
                      className={`s-chip${mode === md ? ' is-active' : ''}`}
                      onClick={() => setMode(md)}
                    >
                      {c.modes[md]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="s-row">
                <label className="s-field">
                  {c.city}
                  <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={24} />
                </label>
                {type === 'service_request' ? (
                  <label className="s-field">
                    {c.deadline}
                    <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
                  </label>
                ) : null}
              </div>
            </>
          ) : null}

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

          {type !== 'tag_verify' ? (
            <div className="s-field">
              {c.tags}
              <div className="tag-input">
                {tags.map((t) => (
                  <span key={t} className="tag-input__chip">
                    #{t}
                    <button type="button" aria-label={c.removeTag} onClick={() => setTags(tags.filter((x) => x !== t))}>
                      ×
                    </button>
                  </span>
                ))}
                <input
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      addTag()
                    }
                  }}
                  onBlur={addTag}
                  placeholder={tags.length < 5 ? c.tagsPlaceholder : ''}
                  disabled={tags.length >= 5}
                />
              </div>
            </div>
          ) : null}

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
            disabled={submitting || anyUploading}
            onClick={() => void submit()}
          >
            {submitting ? c.submitting : c.submit}
          </button>
        </footer>
      </div>
    </div>
  )
}
