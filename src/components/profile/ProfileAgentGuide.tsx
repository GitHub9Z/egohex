'use client'

import { useCallback, useMemo, useState } from 'react'
import {
  GUIDE_STEP_COUNT,
  GUIDE_STEP_ORDER,
  emptyGuideDraft,
  isGuideInputComplete,
  isTagsStep,
  type ProfileGuideDraft,
} from '@/lib/profileGuideSteps'
import { synthesizeProfileCardLocal } from '@/lib/synthesizeProfileLocal'
import { parseRegionFromGuideInput, regionFilled as regionPartsFilled } from '@/lib/userRegion'
import { useLocale } from '@/context/LocaleContext'
import type { zhMessages } from '@/i18n/messages/zh'
import {
  ONBOARDING_QUICK_TAGS,
  PRESET_TAGS,
  categoryForPresetTag,
  flattenTagGroups,
  sanitizeTagGroups,
} from '@/data/presetTags'
import './ProfileAgentGuide.css'

export type ProfileAgentGuideProps = {
  variant?: 'invite' | 'onboarding'
  inviterName?: string
  initialDraft?: Partial<ProfileGuideDraft>
  onComplete: (draft: ProfileGuideDraft) => void | Promise<void>
}

const QUICK_TAG_MAX = 4

function labelForQuickTag(tag: string, locale: 'zh' | 'en', presetTags: typeof zhMessages.presetTags) {
  if (locale === 'zh') return tag
  const cat = categoryForPresetTag(tag)
  if (!cat) return tag
  const idx = PRESET_TAGS[cat].indexOf(tag)
  if (idx < 0) return tag
  return presetTags[cat][idx] ?? tag
}

export function ProfileAgentGuide({
  variant = 'onboarding',
  inviterName,
  initialDraft,
  onComplete,
}: ProfileAgentGuideProps) {
  const { m, locale } = useLocale()
  const pa = m.profileAgent

  const [draft, setDraft] = useState<ProfileGuideDraft>(() => ({
    ...emptyGuideDraft(),
    ...initialDraft,
    tagGroups: sanitizeTagGroups(initialDraft?.tagGroups ?? emptyGuideDraft().tagGroups),
  }))
  const [stepIndex, setStepIndex] = useState(0)
  const [name, setName] = useState(() => initialDraft?.displayName?.trim() ?? '')
  const [role, setRole] = useState(() => initialDraft?.role?.trim() ?? '')
  const [regionInput, setRegionInput] = useState(() => {
    const d = { ...emptyGuideDraft(), ...initialDraft }
    return d.location.trim() || d.province.trim() || ''
  })
  const [error, setError] = useState<string | null>(null)
  const [finishing, setFinishing] = useState(false)

  const step = GUIDE_STEP_ORDER[stepIndex] ?? 'region'
  const tagsStep = isTagsStep(step)

  const stepProgressPercent = Math.round(((stepIndex + 1) / GUIDE_STEP_COUNT) * 100)

  const selectedQuickTags = useMemo(() => flattenTagGroups(draft.tagGroups), [draft.tagGroups])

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
    if (step === 'identity') return name.trim().length >= 1 && role.trim().length >= 2
    if (tagsStep) return selectedQuickTags.length >= 1
    if (step === 'region') {
      const parsed = parseRegionFromGuideInput(regionInput)
      return regionPartsFilled(parsed)
    }
    return false
  }, [name, role, regionInput, selectedQuickTags.length, step, tagsStep])

  const buildDraftFromFields = useCallback((): ProfileGuideDraft => {
    const region = parseRegionFromGuideInput(regionInput)
    return {
      ...draft,
      displayName: name.trim().slice(0, 24),
      role: role.trim().slice(0, 48),
      helpOffer: role.trim(),
      country: region.country.slice(0, 32),
      province: region.province.slice(0, 32),
      location: region.location.slice(0, 32),
      tagGroups: sanitizeTagGroups(draft.tagGroups),
    }
  }, [draft, name, role, regionInput])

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
      if (!isGuideInputComplete(merged)) {
        setError(m.profile.setupIncomplete)
        setFinishing(false)
        return
      }
      const card = synthesizeProfileCardLocal(merged, locale)
      const finalized: ProfileGuideDraft = {
        ...merged,
        displayName: card.displayName || merged.displayName,
        role: card.role || merged.role,
        bio: card.bio,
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
    step === 'identity' && variant === 'invite' && inviterName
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
            <label className="profile-agent__field">
              <span className="profile-agent__label">{pa.fieldRole}</span>
              <input
                className="profile-agent__input"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder={pa.placeholders.role}
                maxLength={48}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && canNext) goNext()
                }}
              />
            </label>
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
          <label className="profile-agent__field">
            <span className="profile-agent__label">{pa.fieldRegion}</span>
            <input
              className="profile-agent__input"
              value={regionInput}
              onChange={(e) => setRegionInput(e.target.value)}
              placeholder={pa.placeholders.region}
              maxLength={48}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canNext) goNext()
              }}
            />
          </label>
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