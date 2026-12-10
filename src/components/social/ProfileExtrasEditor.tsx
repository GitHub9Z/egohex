'use client'

import { useRef, useState } from 'react'
import { uploadImage, type UploadKind } from '@/api/social'
import { AvatarImage } from '@/components/AvatarImage'
import { useLocale } from '@/context/LocaleContext'
import { Select } from '@/components/ui/Select'
import {
  PROFILE_EXTRAS_LIMITS,
  PROFILE_LINK_TYPES,
  PROFILE_STATUSES,
  type ProfileExtras,
  type ProfileLinkType,
  type ProfileStatus,
} from '@/types/profileExtras'
import '@/styles/social.css'

type Props = {
  extras: ProfileExtras
  onChange: (next: ProfileExtras) => void
  avatar: string
  defaultAvatar: string
  onAvatarChange: (url: string) => void
  /** 只保留头像/封面上传 */
  mediaOnly?: boolean
}

export function ProfileExtrasEditor({ extras, onChange, avatar, defaultAvatar, onAvatarChange, mediaOnly = false }: Props) {
  const { m } = useLocale()
  const x = m.social.extras
  const avatarRef = useRef<HTMLInputElement>(null)
  const coverRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState<UploadKind | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [langDraft, setLangDraft] = useState('')
  const set = <K extends keyof ProfileExtras>(key: K, value: ProfileExtras[K]) => onChange({ ...extras, [key]: value })

  const upload = async (file: File | undefined, kind: 'avatar' | 'cover') => {
    if (!file) return
    setUploading(kind)
    setError(null)
    try {
      const res = await uploadImage(file, kind)
      if (kind === 'avatar') onAvatarChange(res.url)
      else set('coverImage', res.url)
    } catch (e) {
      setError(e instanceof Error ? e.message : m.social.common.loadFailed)
    } finally {
      setUploading(null)
      if (avatarRef.current) avatarRef.current.value = ''
      if (coverRef.current) coverRef.current.value = ''
    }
  }

  const addLanguage = () => {
    const v = langDraft.trim().slice(0, 16)
    if (!v || extras.languages.includes(v) || extras.languages.length >= PROFILE_EXTRAS_LIMITS.languages) return
    set('languages', [...extras.languages, v])
    setLangDraft('')
  }

  return (
    <div className="extras-editor">
      <h4>{x.sectionExtras}</h4>

      <div className="extras-editor__media">
        <AvatarImage src={avatar} alt="" className="extras-editor__avatar" />
        <div className="s-segment">
          <button type="button" className="s-btn s-btn--ghost s-btn--sm" disabled={uploading !== null} onClick={() => avatarRef.current?.click()}>
            {uploading === 'avatar' ? x.uploading : `${x.upload}${x.avatar}`}
          </button>
          {avatar !== defaultAvatar ? (
            <button type="button" className="s-btn s-btn--quiet s-btn--sm" onClick={() => onAvatarChange(defaultAvatar)}>
              {x.resetAvatar}
            </button>
          ) : null}
        </div>
        <input ref={avatarRef} type="file" accept="image/*" className="sr-only" onChange={(e) => void upload(e.target.files?.[0], 'avatar')} />
      </div>

      <div className="extras-editor__media">
        <span
          className="extras-editor__cover"
          style={extras.coverImage ? { backgroundImage: `url(${extras.coverImage})` } : undefined}
          aria-hidden
        />
        <div className="s-segment">
          <button type="button" className="s-btn s-btn--ghost s-btn--sm" disabled={uploading !== null} onClick={() => coverRef.current?.click()}>
            {uploading === 'cover' ? x.uploading : `${x.upload}${x.cover}`}
          </button>
          {extras.coverImage ? (
            <button type="button" className="s-btn s-btn--quiet s-btn--sm" onClick={() => set('coverImage', '')}>
              {x.removeCover}
            </button>
          ) : null}
        </div>
        <input ref={coverRef} type="file" accept="image/*" className="sr-only" onChange={(e) => void upload(e.target.files?.[0], 'cover')} />
      </div>
      {error ? <p className="s-error" role="alert">{error}</p> : null}

      {!mediaOnly ? (
        <>
      <label className="s-field">
        {x.status}
        <Select
          value={extras.status}
          placeholder={x.statusNone}
          options={[{ value: '', label: x.statusNone }, ...PROFILE_STATUSES.map((st) => ({ value: st, label: x.statuses[st] }))]}
          onChange={(v) => set('status', v as ProfileStatus | '')}
          ariaLabel={x.status}
        />
      </label>

      {(['offer', 'focus', 'seeking'] as const).map((key) => (
        <label key={key} className="s-field">
          {x[key]}
          <textarea
            rows={2}
            maxLength={PROFILE_EXTRAS_LIMITS.text}
            value={extras[key]}
            placeholder={x[`${key}Placeholder` as const]}
            onChange={(e) => set(key, e.target.value)}
          />
        </label>
      ))}

      <div className="s-field">
        {x.experience}
        <div className="extras-editor__rows">
          {extras.experiences.map((row, i) => (
            <div key={i} className="extras-editor__row">
              <input className="s-input" placeholder={x.company} value={row.company} maxLength={40}
                onChange={(e) => set('experiences', extras.experiences.map((r, j) => (j === i ? { ...r, company: e.target.value } : r)))} />
              <input className="s-input" placeholder={x.jobTitle} value={row.title} maxLength={40}
                onChange={(e) => set('experiences', extras.experiences.map((r, j) => (j === i ? { ...r, title: e.target.value } : r)))} />
              <input className="s-input" placeholder={x.years} value={row.years} maxLength={20}
                onChange={(e) => set('experiences', extras.experiences.map((r, j) => (j === i ? { ...r, years: e.target.value } : r)))} />
              <button type="button" className="s-btn s-btn--quiet s-btn--sm" onClick={() => set('experiences', extras.experiences.filter((_, j) => j !== i))}>
                {x.remove}
              </button>
            </div>
          ))}
        </div>
        {extras.experiences.length < PROFILE_EXTRAS_LIMITS.experiences ? (
          <button type="button" className="s-btn s-btn--ghost s-btn--sm" style={{ alignSelf: 'flex-start' }}
            onClick={() => set('experiences', [...extras.experiences, { company: '', title: '', years: '' }])}>
            + {x.addExperience}
          </button>
        ) : null}
      </div>

      <div className="s-field">
        {x.education}
        <div className="extras-editor__rows">
          {extras.education.map((row, i) => (
            <div key={i} className="extras-editor__row">
              <input className="s-input" placeholder={x.school} value={row.school} maxLength={40}
                onChange={(e) => set('education', extras.education.map((r, j) => (j === i ? { ...r, school: e.target.value } : r)))} />
              <input className="s-input" placeholder={x.major} value={row.major} maxLength={40}
                onChange={(e) => set('education', extras.education.map((r, j) => (j === i ? { ...r, major: e.target.value } : r)))} />
              <input className="s-input" placeholder={x.years} value={row.years} maxLength={20}
                onChange={(e) => set('education', extras.education.map((r, j) => (j === i ? { ...r, years: e.target.value } : r)))} />
              <button type="button" className="s-btn s-btn--quiet s-btn--sm" onClick={() => set('education', extras.education.filter((_, j) => j !== i))}>
                {x.remove}
              </button>
            </div>
          ))}
        </div>
        {extras.education.length < PROFILE_EXTRAS_LIMITS.education ? (
          <button type="button" className="s-btn s-btn--ghost s-btn--sm" style={{ alignSelf: 'flex-start' }}
            onClick={() => set('education', [...extras.education, { school: '', major: '', years: '' }])}>
            + {x.addEducation}
          </button>
        ) : null}
      </div>

      <div className="s-field">
        {x.links}
        <div className="extras-editor__rows">
          {extras.links.map((row, i) => (
            <div key={i} className="extras-editor__row">
              <Select
                value={row.type}
                options={PROFILE_LINK_TYPES.map((t) => ({ value: t, label: x.linkTypes[t] }))}
                onChange={(v) => set('links', extras.links.map((r, j) => (j === i ? { ...r, type: v as ProfileLinkType } : r)))}
                ariaLabel={x.linkTypes[row.type]}
              />
              <input className="s-input" placeholder={row.type === 'wechat' ? x.wechatValue : x.linkValue} value={row.value} maxLength={200}
                onChange={(e) => set('links', extras.links.map((r, j) => (j === i ? { ...r, value: e.target.value } : r)))} />
              <button type="button" className="s-btn s-btn--quiet s-btn--sm" onClick={() => set('links', extras.links.filter((_, j) => j !== i))}>
                {x.remove}
              </button>
            </div>
          ))}
        </div>
        {extras.links.length < PROFILE_EXTRAS_LIMITS.links ? (
          <button type="button" className="s-btn s-btn--ghost s-btn--sm" style={{ alignSelf: 'flex-start' }}
            onClick={() => set('links', [...extras.links, { type: 'web', value: '' }])}>
            + {x.addLink}
          </button>
        ) : null}
      </div>

      <div className="s-field">
        {x.languages}
        <div className="tag-input">
          {extras.languages.map((l) => (
            <span key={l} className="tag-input__chip">
              {l}
              <button type="button" aria-label={x.remove} onClick={() => set('languages', extras.languages.filter((v) => v !== l))}>×</button>
            </span>
          ))}
          <input
            value={langDraft}
            placeholder={x.languagesPlaceholder}
            onChange={(e) => setLangDraft(e.target.value)}
            onBlur={addLanguage}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                addLanguage()
              }
            }}
          />
        </div>
      </div>
        </>
      ) : null}
    </div>
  )
}
