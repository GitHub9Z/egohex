'use client'

import { useState } from 'react'
import { useLocale } from '@/context/LocaleContext'
import {
  CUSTOM_TAG_LIMIT,
  TAG_CATEGORIES,
  cleanCustomTag,
  isPresetTag,
  type TagCategory,
  type UserTagGroups,
} from '@/data/presetTags'

/** 预设标签之外，每类允许再加少量自定义标签 */
export function CustomTagInput({
  value,
  onChange,
}: {
  value: UserTagGroups
  onChange: (next: UserTagGroups) => void
}) {
  const { m } = useLocale()
  const x = m.social.extras
  const [category, setCategory] = useState<TagCategory>('skill')
  const [draft, setDraft] = useState('')
  const customs = value[category].filter((t) => !isPresetTag(category, t))
  const full = customs.length >= CUSTOM_TAG_LIMIT

  const add = () => {
    const tag = cleanCustomTag(draft)
    if (!tag || full || value[category].includes(tag)) return
    onChange({ ...value, [category]: [...value[category], tag] })
    setDraft('')
  }

  return (
    <div className="s-field">
      {x.customTag}
      <div className="extras-editor__row">
        <select className="s-input" value={category} onChange={(e) => setCategory(e.target.value as TagCategory)}>
          {TAG_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {m.tagCategories[c]}
            </option>
          ))}
        </select>
        <input
          className="s-input"
          value={draft}
          maxLength={12}
          disabled={full}
          placeholder={full ? x.customTagFull : x.customTagPlaceholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              add()
            }
          }}
        />
        <button type="button" className="s-btn s-btn--ghost s-btn--sm" disabled={full || !draft.trim()} onClick={add}>
          {x.customTagAdd}
        </button>
      </div>
      {customs.length ? (
        <div className="tag-input" style={{ border: 'none', padding: 0 }}>
          {customs.map((t) => (
            <span key={t} className="tag-input__chip">
              {t}
              <button
                type="button"
                aria-label={x.remove}
                onClick={() => onChange({ ...value, [category]: value[category].filter((v) => v !== t) })}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}
