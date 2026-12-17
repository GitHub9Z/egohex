'use client'

import { useCallback, useMemo, useState } from 'react'
import {
  GUIDE_STEP_COUNT,
  GUIDE_STEP_ORDER,
  emptyGuideDraft,
  inviteExampleProfile,
  isGuideInputComplete,
  isTagsStep,
  type ProfileGuideDraft,
} from '@/lib/profileGuideSteps'
import { synthesizeProfileCardLocal } from '@/lib/synthesizeProfileLocal'
import { regionFilled as regionPartsFilled } from '@/lib/userRegion'
import { useLocale } from '@/context/LocaleContext'
import type { zhMessages } from '@/i18n/messages/zh'
import {
  ONBOARDING_QUICK_TAGS,
  PRESET_TAGS,
  categoryForPresetTag,
  flattenTagGroups,
  sanitizeTagGroups,
} from '@/data/presetTags'
import { RegionPicker } from '@/components/RegionPicker'
import { Select } from '@/components/ui/Select'
import './ProfileAgentGuide.css'

export type ProfileAgentGuideProps = {
  variant?: 'invite' | 'onboarding'
  inviterName?: string
  initialDraft?: Partial<ProfileGuideDraft>
  onComplete: (draft: ProfileGuideDraft) => void | Promise<void>
}

const QUICK_TAG_MAX = 4

const COUNTRY_OPTIONS = [
  '中国',
  '中国香港',
  '中国澳门',
  '中国台湾',
  '美国',
  '加拿大',
  '英国',
  '法国',
  '德国',
  '日本',
  '韩国',
  '新加坡',
  '澳大利亚',
  '新西兰',
  '其他',
].map((c) => ({ value: c, label: c }))

function labelForQuickTag(tag: string, locale: 'zh' | 'en', presetTags: typeof zhMessages.presetTags) {
  if (locale === 'zh') return tag
  const cat = categoryForPresetTag(tag)
  if (!cat) return tag
  const idx = PRESET_TAGS[cat].indexOf(tag)
  if (idx < 0) return tag
  return presetTags[cat][idx] ?? tag
}

function buildInitialDraft(
  variant: 'invite' | 'onboarding',
  locale: 'zh' | 'en',
  initialDraft?: Partial<ProfileGuideDraft>,
): ProfileGuideDraft {
  const base = emptyGuideDraft()
  const example = variant === 'invite' ? inviteExampleProfile(locale) : { role: '', bio: '' }
  return {
    ...base,
    ...example,
    ...initialDraft,
    role: (initialDraft?.role?.trim() || example.role || '').slice(0, 48),
    bio: (initialDraft?.bio?.trim() || example.bio || '').slice(0, 280),
    country: initialDraft?.country?.trim() || base.country,
    tagGroups: sanitizeTagGroups(initialDraft?.tagGroups ?? base.tagGroups),
  }
}

export function ProfileAgentGuide({
  variant = 'onboarding',
  inviterName,
  initialDraft,
  onComplete,
}: ProfileAgentGuideProps) {
  const { m, locale } = useLocale()
  const pa = m.profileAgent
  const inviteMode = variant === 'invite'

  const [seed] = useState(() => buildInitialDraft(variant, locale, initialDraft))
  const [draft, setDraft] = useState<ProfileGuideDraft>(seed)
  const [stepIndex, setStepIndex] = useState(0)
  const [name, setName] = useState(seed.displayName)
  const [role, setRole] = useState(seed.role)
  const [bio, setBio] = useState(seed.bio)
  const [error, setError] = useState<string | null>(null)
  const [finishing, setFinishing] = useState(false)

  const step = GUIDE_STEP_ORDER[stepIndex] ?? 'region'
  const tagsStep = isTagsStep(step)
  const stepProgressPercent = Math.round(((stepIndex + 1) / GUIDE_STEP_COUNT) * 100)
  const selectedQuickTags = useMemo(() => flattenTagGroups(draft.tagGroups), [draft.tagGroups])
  const country = draft.country.trim() || '中国'

  const toggleQuickTag = (tag: string) => {
    const cat = categoryForPresetTag(tag)
    if (!cat) return
    setDraft((prev) => {
      const flat = flattenTagGroups(prev.tagGroups)
      if (flat.includes(tag)) {
        return {
          ...prev,
          tagGroups: {
            ...prev.tagGroups,
            [cat]: prev.tagGroups[cat].filter((t) => t !== tag),
          },
        }
      }
      if (flat.length >= QUICK_TAG_MAX) return prev
      const limit = prev.tagGroups[cat].length
      const max = cat === 'hobby' ? 4 : cat === 'career' ? 3 : 5
      if (limit >= max) return prev
      return {
        ...prev,
        tagGroups: { ...prev.tagGroups, [cat]: [...prev.tagGroups[cat], tag] },
      }
    })
  }

  const canNext = useMemo(() => {
    if (step === 'identity') {
      if (name.trim().length < 1) return false
      if (inviteMode) return role.trim().length >= 1 && bio.trim().length >= 8
      return true
    }
    if (tagsStep) return selectedQuickTags.length >= 1
    if (step === 'region') {
      const c = draft.country.trim() || '中国'
      if (c === '中国') return Boolean(draft.province.trim() && draft.location.trim())
      return regionPartsFilled({
        country: draft.country,
        province: draft.province,
        location: draft.location,
      })
    }
    return false
  }, [name, role, bio, draft.country, draft.province, draft.location, selectedQuickTags.length, step, tagsStep, inviteMode])

  const buildDraftFromFields = useCallback((): ProfileGuideDraft => {
    return {
      ...draft,
      displayName: name.trim().slice(0, 24),
      role: role.trim().slice(0, 48),
      bio: bio.trim().slice(0, 280),
      helpOffer: role.trim(),
      country: draft.country.trim().slice(0, 32) || '中国',
      province: draft.province.trim().slice(0, 32),
      location: draft.location.trim().slice(0, 32),
      tagGroups: sanitizeTagGroups(draft.tagGroups),
    }
  }, [draft, name, role, bio])

  const finish = () => {
    void (async () => {
      setFinishing(true)
      setError(null)
      const merged = buildDraftFromFields()
      if (!regionPartsFilled({ country: merged.country, province: merged.province, location: merged.location })) {
        setError(pa.regionInvalid)
        setFinishing(false)
        return
      }
      if (!isGuideInputComplete(merged, variant)) {
        setError(m.profile.setupIncomplete)
        setFinishing(false)
        return
      }
      const card = synthesizeProfileCardLocal(merged, locale)
      const finalized: ProfileGuideDraft = {
        ...merged,
        displayName: card.displayName || merged.displayName,
        role: merged.role.trim() || card.role,
        bio: merged.bio.trim().length >= 8 ? merged.bio.trim() : card.bio,
        scene: card.scene || merged.scene,
      }
      try {
        await onComplete(finalized)
      } finally {
        setFinishing(false)
      }
    })()
  }

  const goNext = () => {
    setError(null)
    if (!canNext) return
    if (step === 'identity') {
      setDraft((d) => ({
        ...d,
        displayName: name.trim().slice(0, 24),
        role: role.trim().slice(0, 48),
        bio: bio.trim().slice(0, 280),
      }))
    }
    if (stepIndex >= GUIDE_STEP_ORDER.length - 1) {
      finish()
      return
    }
    setStepIndex((i) => i + 1)
  }

  const goBack = () => {
    if (stepIndex <= 0 || finishing) return
    setError(null)
    setStepIndex((i) => i - 1)
  }

  const stepTitle = pa.stepTitles[step]
  const stepHint =
    step === 'identity' && inviteMode && inviterName
      ? pa.greetingInvite(inviterName)
      : pa.stepHints[step]

  return (
    <div className="profile-agent profile-agent--wizard">
      <div className="profile-agent__progress">
        <div className="profile-agent__progress-meta">
          <span>{pa.progressLabel(stepIndex + 1, GUIDE_STEP_COUNT)}</span>
          <span>{stepProgressPercent}%</span>
        </div>
        <div className="profile-agent__progress-track">
          <div
            className="profile-agent__progress-bar"
            style={{ width: `${stepProgressPercent}%` }}
          />
        </div>
      </div>

      <div className="profile-agent__step">
        <h3 className="profile-agent__step-title">{stepTitle}</h3>
        <p className="profile-agent__step-hint">{stepHint}</p>

        {step === 'identity' ? (
          <div className="profile-agent__fields">
            <label className="profile-agent__field">
              <span className="profile-agent__label">{pa.fieldName}</span>
              <input
                className="profile-agent__input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={pa.placeholders.name}
                maxLength={24}
                autoFocus
              />
            </label>
            {inviteMode ? (
              <>
                <label className="profile-agent__field">
                  <span className="profile-agent__label">{pa.fieldRole}</span>
                  <input
                    className="profile-agent__input"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder={pa.placeholders.role}
                    maxLength={48}
                  />
                </label>
                <label className="profile-agent__field">
                  <span className="profile-agent__label">{pa.fieldBio}</span>
                  <textarea
                    className="profile-agent__textarea"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder={pa.placeholders.bio}
                    rows={4}
                    maxLength={280}
                  />
                  <span className="profile-agent__meta">{pa.bioExampleHint}</span>
                </label>
              </>
            ) : null}
          </div>
        ) : null}

        {tagsStep ? (
          <div className="profile-agent__tag-groups profile-agent__tag-groups--quick">
            <p className="profile-agent__meta">
              {pa.quickTagMeta(selectedQuickTags.length, QUICK_TAG_MAX)}
            </p>
            <div className="profile-agent__chips">
              {ONBOARDING_QUICK_TAGS.map((tag) => {
                const on = selectedQuickTags.includes(tag)
                const disabled = !on && selectedQuickTags.length >= QUICK_TAG_MAX
                return (
                  <button
                    key={tag}
                    type="button"
                    className={`profile-agent__chip${on ? ' is-on' : ''}`}
                    disabled={disabled || finishing}
                    onClick={() => toggleQuickTag(tag)}
                  >
                    {labelForQuickTag(tag, locale, m.presetTags)}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        {step === 'region' ? (
          <div className="profile-agent__fields profile-agent__fields--region">
            <label className="profile-agent__field">
              <span className="profile-agent__label">{pa.fieldCountry}</span>
              <Select
                value={country}
                options={COUNTRY_OPTIONS}
                onChange={(next) => setDraft((d) => ({ ...d, country: next, province: '', location: '' }))}
                ariaLabel={pa.fieldCountry}
              />
            </label>
            {country === '中国' ? (
              <RegionPicker
                province={draft.province}
                location={draft.location}
                onChange={(province, location) =>
                  setDraft((d) => ({ ...d, country: '中国', province, location }))
                }
              />
            ) : (
              <label className="profile-agent__field">
                <span className="profile-agent__label">{pa.fieldCity}</span>
                <input
                  className="profile-agent__input"
                  value={draft.location}
                  onChange={(e) => setDraft((d) => ({ ...d, province: '', location: e.target.value }))}
                  placeholder={pa.placeholders.city}
                  maxLength={32}
                  autoFocus
                />
              </label>
            )}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="profile-agent__error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="profile-agent__actions profile-agent__actions--split">
        {stepIndex > 0 ? (
          <button type="button" className="profile-agent__ghost" disabled={finishing} onClick={goBack}>
            {pa.back}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          className="profile-agent__primary"
          disabled={finishing || !canNext}
          onClick={goNext}
        >
          {finishing
            ? pa.working
            : stepIndex >= GUIDE_STEP_ORDER.length - 1
              ? pa.finish
              : pa.continue}
        </button>
      </div>
    </div>
  )
}
