import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, MessageSquare, UserMinus } from 'lucide-react'
import { BackButton } from '@/components/BackButton'
import { H5StackBack } from '@/components/H5StackBack'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useH5Stack } from '@/hooks/useH5Stack'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { UserRegionDisplay } from '@/components/UserRegionDisplay'
import { ValuePanelStylePicker } from '@/components/ValuePanelStylePicker'
import { valuePanelClassName } from '@/types/valuePanelStyle'
import {
  buildShareText,
  buildUserCardView,
  peopleToNetworkLinks,
  loadUserCardAsync,
  saveUserCardAsync,
} from '@/lib/userCard'
import { AvatarImage } from '@/components/AvatarImage'
import { LanguagePicker } from '@/components/LanguagePicker'
import { TagPresetPicker } from '@/components/TagPresetPicker'
import { ProfileAgentGuide } from '@/components/profile/ProfileAgentGuide'
import type { ProfileGuideDraft } from '@/lib/profileGuideSteps'
import { UserCardTagGroups } from '@/components/UserCardTagGroups'
import type { HubTab } from '@/types/profileHub'
import type { Person } from '@/types/person'
import type { UserCard } from '@/types/userCard'
import type { TagCategory } from '@/data/presetTags'
import { flattenTagGroups } from '@/data/presetTags'
import { syncTagMeta } from '@/lib/tagMeta'
import { regionFilled } from '@/lib/userRegion'
import { defaultAvatarForUser } from '@/lib/userCard'
import { removeFriend } from '@/api/social'
import { ECoinDisplay } from '@/components/ECoinDisplay'
import { ECoinMark } from '@/components/ECoinMark'
import { fetchVibeConfig } from '@/lib/vibeClient'
import { createInviteLink } from '@/api/invite'
import { MeAppHome } from '@/components/MeAppHome'
import { EmptyState } from '@/components/EmptyState'
import { MePageSkeleton, NetworkListSkeleton } from '@/components/skeletons/PageSkeletons'
import { DmPanel } from '@/components/messages/DmPanel'
import { PublicAccountSettings } from '@/components/profile/PublicAccountSettings'
import { PushNotificationSettings } from '@/components/profile/PushNotificationSettings'
import { BlockedListSettings } from '@/components/social/BlockedListSettings'
import { ProfileExtrasEditor } from '@/components/social/ProfileExtrasEditor'
import { ProfileExtrasView } from '@/components/social/ProfileExtrasView'
import { CustomTagInput } from '@/components/social/CustomTagInput'
import '@/styles/value-figure.css'
import '@/styles/ecoin.css'
import '@/styles/value-panel.css'
import './UserProfileHub.css'

type UserProfileHubProps = {
  variant?: 'overlay' | 'page'
  open: boolean
  initialTab: HubTab
  networkPeople?: Person[]
  networkBootstrapping?: boolean
  initialDmPeerId?: string | null
  onDmPeerConsumed?: () => void
  onOpenDm?: (peerId: string) => void
  profileSetupRequired?: boolean
  onProfileSetupComplete?: () => void
  /** 从个人主页「编辑资料」进来时直接进入编辑态 */
  initialEditing?: boolean
  onClose: () => void
  onSelectPerson: (personId: string) => void
  /** 删除好友后让外层刷新人脉 */
  onNetworkChanged?: () => void
}

function regionFilledOnCard(card: UserCard): boolean {
  return regionFilled({
    country: card.country,
    province: card.province,
    location: card.location,
  })
}

function isProfileSetupComplete(card: UserCard): boolean {
  return (
    card.displayName.trim().length >= 1 &&
    card.role.trim().length >= 2 &&
    card.bio.trim().length >= 8 &&
    flattenTagGroups(card.tagGroups).length >= 1 &&
    regionFilledOnCard(card)
  )
}

function SettingsPanel({
  onClose,
  h5Stack,
  vibePageEnabled,
  vibeLinkLabel,
}: {
  onClose: () => void
  h5Stack: boolean
  vibePageEnabled: boolean
  vibeLinkLabel: string
}) {
  const { m } = useLocale()
  return (
    <>
      <header className={`profile-hub__head${h5Stack ? ' profile-hub__head--h5' : ''}`}>
        {h5Stack ? <H5StackBack onClick={onClose} label={m.nav.back} /> : null}
        <h2 id="profile-hub-title">{m.profile.tabSettings}</h2>
        {!h5Stack ? (
          <button type="button" className="profile-hub__close" onClick={onClose} aria-label={m.profile.close}>
            ✕
          </button>
        ) : null}
      </header>
      <div className="profile-hub__panel profile-hub__panel--settings">
        <p className="profile-hub__settings-title">{m.profile.settingsLanguageTitle}</p>
        <p className="profile-hub__settings-hint">{m.profile.settingsLanguageHint}</p>
        <LanguagePicker variant="panel" />
        <p className="profile-hub__settings-hint">{m.profile.publicAccount.signInRequired}</p>
        <SettingsExtras vibePageEnabled={vibePageEnabled} vibeLinkLabel={vibeLinkLabel} />
      </div>
    </>
  )
}

function SettingsExtras({ vibePageEnabled, vibeLinkLabel }: { vibePageEnabled: boolean; vibeLinkLabel: string }) {
  if (!vibePageEnabled) return null
  return (
    <p className="profile-hub__vibe-entry">
      <Link href="/vibe">{vibeLinkLabel}</Link>
    </p>
  )
}

function hubTabTitle(tab: HubTab, labels: { tabCard: string; tabNetwork: string; tabMessages: string; tabSettings: string }): string {
  switch (tab) {
    case 'network':
      return labels.tabNetwork
    case 'messages':
      return labels.tabMessages
    case 'settings':
      return labels.tabSettings
    default:
      return labels.tabCard
  }
}

export function UserProfileHub({
  variant = 'overlay',
  open,
  initialTab,
  networkPeople = [],
  networkBootstrapping = false,
  initialDmPeerId = null,
  onDmPeerConsumed,
  onOpenDm,
  profileSetupRequired = false,
  onProfileSetupComplete,
  initialEditing = false,
  onClose,
  onSelectPerson,
  onNetworkChanged,
}: UserProfileHubProps) {
  const router = useRouter()
  const { user, updateProfile } = useAuth()
  const { locale, m } = useLocale()
  const [tab, setTab] = useState<HubTab>(initialTab)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<UserCard | null>(null)
  const [shareNote, setShareNote] = useState<string | null>(null)
  const [setupError, setSetupError] = useState<string | null>(null)
  const [vibePageEnabled, setVibePageEnabled] = useState(false)
  const [activeDmPeerId, setActiveDmPeerId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const wasOpenRef = useRef(false)
  const noteTimerRef = useRef<number | null>(null)

  const settingsOnly = tab === 'settings' && !user
  const isPage = variant === 'page'
  const showHub = isPage ? settingsOnly || Boolean(user) : open && (settingsOnly || Boolean(user))
  const h5Stack = useH5Stack()
  const showSectionTabs = !profileSetupRequired && !isPage
  const hubTitle = profileSetupRequired
    ? m.profile.onboardingTitle
    : isPage
      ? hubTabTitle(tab, m.profile)
      : m.profile.title

  const handleClose = useCallback(() => {
    setActiveDmPeerId(null)
    onClose()
  }, [onClose])

  useEscapeKey(showHub && !profileSetupRequired, handleClose)
  useBodyScrollLock(showHub && !isPage)

  useEffect(() => {
    void fetchVibeConfig().then((c) => setVibePageEnabled(c.enabled))
  }, [])

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setTab(profileSetupRequired ? 'card' : initialTab)
      setActiveDmPeerId(null)
      setEditing(initialEditing && !profileSetupRequired)
      setShareNote(null)
      setSetupError(null)
    }
    if (!open) {
      wasOpenRef.current = false
      setActiveDmPeerId(null)
    } else {
      wasOpenRef.current = true
    }
  }, [open, initialTab, profileSetupRequired, initialEditing])

  useEffect(() => {
    if (isPage) setTab(initialTab)
  }, [initialTab, isPage])

  useEffect(() => {
    if (isPage && initialEditing && !profileSetupRequired) setEditing(true)
  }, [isPage, initialEditing, profileSetupRequired])

  useEffect(() => {
    if ((!isPage && !open) || !initialDmPeerId) return
    setTab('messages')
    setActiveDmPeerId(initialDmPeerId)
    onDmPeerConsumed?.()
  }, [isPage, open, initialDmPeerId, onDmPeerConsumed])

  const startDm = useCallback(
    (peerId: string) => {
      setTab('messages')
      setActiveDmPeerId(peerId)
      onOpenDm?.(peerId)
    },
    [onOpenDm],
  )

  useEffect(() => {
    if (!user || settingsOnly || (!isPage && !open)) return
    let active = true
    void loadUserCardAsync(user, locale).then((card) => {
      if (active) setDraft(card)
    })
    return () => {
      active = false
    }
  }, [user, open, locale, settingsOnly, isPage])

  const view = useMemo(() => {
    if (!user || !draft) return null
    return buildUserCardView(user, draft, locale)
  }, [user, draft, locale])

  const cardReady = Boolean(user && draft && view)

  const network = useMemo(
    () => (user ? peopleToNetworkLinks(networkPeople, locale) : []),
    [user, networkPeople, locale],
  )

  const tagLevelName = view ? m.value.tagLevels[view.value.tagLevel] : ''

  // 升级标签必须发认证博客、由好友背书；这里只负责跳到发布页并预选标签
  const handleRequestVerify = useCallback((category: TagCategory, tag: string) => {
    const q = new URLSearchParams({ compose: 'tag_verify', cat: category, tag })
    window.location.assign(`/feed?${q}`)
  }, [])

  const handleRemoveFriend = useCallback(
    async (personId: string, name: string) => {
      if (!window.confirm(m.social.profile.removeFriendConfirm(name))) return
      try {
        await removeFriend(personId)
        onNetworkChanged?.()
      } catch (e) {
        window.alert(e instanceof Error ? e.message : m.social.common.loadFailed)
      }
    },
    [m.social.profile, m.social.common.loadFailed, onNetworkChanged],
  )

  const handleGuideComplete = useCallback(
    (guide: ProfileGuideDraft) => {
      if (!draft || !user) return
      setSetupError(null)
      const tagGroups = guide.tagGroups
      const merged: UserCard = {
        ...draft,
        displayName: guide.displayName,
        role: guide.role,
        bio: guide.bio,
        tagGroups,
        tagMeta: syncTagMeta(tagGroups, draft.tagMeta),
        country: guide.country,
        province: guide.province,
        location: guide.location,
        scene: guide.scene,
        updatedAt: new Date().toISOString(),
      }
      return saveUserCardAsync(merged)
        .then((saved) => {
          if (saved.displayName !== user.displayName) {
            updateProfile({ displayName: saved.displayName })
          }
          setDraft(saved)
          onProfileSetupComplete?.()
          handleClose()
        })
        .catch((e) => {
          setSetupError(e instanceof Error ? e.message : m.profile.saveFailed)
          throw e
        })
    },
    [draft, user, updateProfile, onProfileSetupComplete, handleClose, m.profile.saveFailed],
  )

  const handleSave = useCallback(() => {
    if (!draft || !user) return
    if (profileSetupRequired && !isProfileSetupComplete(draft)) {
      setSetupError(m.profile.setupIncomplete)
      return
    }
    setSetupError(null)
    setSaving(true)
    void saveUserCardAsync(draft)
      .then((saved) => {
        if (saved.displayName !== user.displayName) {
          updateProfile({ displayName: saved.displayName })
        }
        setDraft(saved)
        if (profileSetupRequired) {
          onProfileSetupComplete?.()
          handleClose()
          return
        }
        setEditing(false)
      })
      .catch((e) => {
        setSetupError(e instanceof Error ? e.message : m.profile.saveFailed)
      })
      .finally(() => setSaving(false))
  }, [
    draft,
    user,
    updateProfile,
    profileSetupRequired,
    onProfileSetupComplete,
    handleClose,
    m.profile.setupIncomplete,
    m.profile.saveFailed,
  ])

  useEffect(() => {
    return () => {
      if (noteTimerRef.current) window.clearTimeout(noteTimerRef.current)
    }
  }, [])

  const scheduleShareNote = useCallback((text: string | null, ms: number) => {
    if (noteTimerRef.current) window.clearTimeout(noteTimerRef.current)
    setShareNote(text)
    if (text) {
      noteTimerRef.current = window.setTimeout(() => setShareNote(null), ms)
    }
  }, [])

  const handleInvite = useCallback(async () => {
    try {
      const { url } = await createInviteLink()
      await navigator.clipboard.writeText(url)
      scheduleShareNote(m.profile.inviteCopied, 2800)
    } catch (e) {
      const detail = e instanceof Error ? e.message : ''
      scheduleShareNote(
        detail ? `${m.profile.inviteFailed}（${detail}）` : m.profile.inviteFailed,
        2800,
      )
    }
  }, [m.profile.inviteCopied, m.profile.inviteFailed, scheduleShareNote])

  const handleShare = useCallback(async () => {
    if (!view) return
    const text = buildShareText(view, locale)
    try {
      await navigator.clipboard.writeText(text)
      scheduleShareNote(m.profile.shareCopied, 2400)
    } catch {
      scheduleShareNote(m.profile.shareFailed, 2400)
    }
  }, [view, locale, m.profile.shareCopied, m.profile.shareFailed, scheduleShareNote])

  const hubClassName = `profile-hub${tab === 'messages' ? ' profile-hub--messaging' : ''}${
    tab === 'messages' && activeDmPeerId ? ' profile-hub--dm-detail' : ''
  }${tab === 'network' ? ' profile-hub--network' : ''}${isPage ? ' profile-hub--route' : ''}`

  const hubInner = (
            settingsOnly ? (
              <SettingsPanel
                onClose={handleClose}
                h5Stack={h5Stack}
                vibePageEnabled={vibePageEnabled}
                vibeLinkLabel={m.vibe.openFromSettings}
              />
            ) : (
              <>
                <header
                  className={`profile-hub__head${
                    h5Stack && !profileSetupRequired && !isPage ? ' profile-hub__head--h5' : ''
                  }${isPage && h5Stack ? ' profile-hub__head--route' : ''}`}
                >
                  {isPage ? (
                    <BackButton
                      onClick={tab === 'settings' ? () => router.push('/me') : handleClose}
                      label={m.nav.back}
                      className="profile-hub__back"
                    />
                  ) : h5Stack && !profileSetupRequired ? (
                    <H5StackBack onClick={handleClose} label={m.nav.back} />
                  ) : null}
                  <h2 id="profile-hub-title">{hubTitle}</h2>
                  {!h5Stack && !profileSetupRequired && !isPage ? (
                    <button
                      type="button"
                      className="profile-hub__close"
                      onClick={handleClose}
                      aria-label={m.profile.close}
                    >
                      ✕
                    </button>
                  ) : null}
                </header>

                {profileSetupRequired ? (
                  <p className="profile-hub__onboarding-hint">{m.profile.onboardingHint}</p>
                ) : null}

                {showSectionTabs ? (
                <div className="profile-hub__tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'card'}
                    className={`profile-hub__tab${tab === 'card' ? ' is-active' : ''}`}
                    onClick={() => setTab('card')}
                  >
                    {m.profile.tabCard}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'network'}
                    className={`profile-hub__tab${tab === 'network' ? ' is-active' : ''}`}
                    onClick={() => setTab('network')}
                  >
                    {m.profile.tabNetwork}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'messages'}
                    className={`profile-hub__tab${tab === 'messages' ? ' is-active' : ''}`}
                    onClick={() => {
                      setTab('messages')
                      setActiveDmPeerId(null)
                    }}
                  >
                    {m.profile.tabMessages}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'settings'}
                    className={`profile-hub__tab${tab === 'settings' ? ' is-active' : ''}`}
                    onClick={() => setTab('settings')}
                  >
                    {m.profile.tabSettings}
                  </button>
                </div>
                ) : null}

                {tab === 'settings' ? (
                  <div className="profile-hub__panel profile-hub__panel--settings">
                    <p className="profile-hub__settings-title">{m.profile.settingsLanguageTitle}</p>
                    <p className="profile-hub__settings-hint">{m.profile.settingsLanguageHint}</p>
                    <LanguagePicker variant="panel" />
                    {user ? <PushNotificationSettings /> : null}
                    {user ? (
                      <PublicAccountSettings
                        onUpdated={(isPublic) =>
                          setDraft((d) => (d ? { ...d, isPublicAccount: isPublic } : d))
                        }
                      />
                    ) : null}
                    {user ? <BlockedListSettings /> : null}
                    <SettingsExtras vibePageEnabled={vibePageEnabled} vibeLinkLabel={m.vibe.openFromSettings} />
                  </div>
                ) : null}

                {tab === 'card' && user && !profileSetupRequired && !cardReady ? (
                  <div
                    className={`profile-hub__panel${isPage ? ' profile-hub__panel--me-app' : ''}`}
                  >
                    <MePageSkeleton />
                  </div>
                ) : null}

                {tab === 'card' && draft && user && profileSetupRequired ? (
                  <motion.div
                    key="card-agent"
                    className="profile-hub__panel profile-hub__panel--agent"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <ProfileAgentGuide variant="onboarding" initialDraft={draft} onComplete={handleGuideComplete} />
                    <button
                      type="button"
                      className="profile-hub__ghost profile-hub__skip"
                      onClick={() => {
                        onProfileSetupComplete?.()
                        handleClose()
                      }}
                    >
                      {m.social.onboarding.skip}
                    </button>
                    {setupError ? (
                      <p className="profile-hub__setup-error" role="alert">
                        {setupError}
                      </p>
                    ) : null}
                  </motion.div>
                ) : null}

                {tab === 'card' && view && draft && !profileSetupRequired && isPage && !editing ? (
                  <motion.div
                    key="card-me-app"
                    className="profile-hub__panel profile-hub__panel--me-app"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <MeAppHome
                      view={view}
                      avatarSrc={draft.image}
                      incomplete={!isProfileSetupComplete(draft)}
                      onCompleteProfile={() => setEditing(true)}
                      onInvite={() => void handleInvite()}
                      onShare={() => void handleShare()}
                      shareNote={shareNote}
                    />
                  </motion.div>
                ) : null}

                {tab === 'card' && view && draft && !profileSetupRequired && (!isPage || editing) ? (
                  <motion.div
                    key="card"
                    className="profile-hub__panel"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    {!editing && !isProfileSetupComplete(draft) ? (
                      <div className="profile-hub__incomplete" role="status">
                        <span>{m.social.onboarding.incompleteBanner}</span>
                        <button type="button" className="profile-hub__ghost" onClick={() => setEditing(true)}>
                          {m.social.onboarding.complete}
                        </button>
                      </div>
                    ) : null}
                    <div className="profile-hub__hero">
                      <AvatarImage
                        src={draft.image}
                        alt={view.displayName}
                        className="profile-hub__avatar"
                      />
                      <div className="profile-hub__identity">
                        {editing ? (
                          <input
                            className="profile-hub__input profile-hub__input--title"
                            value={draft.displayName}
                            onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                            maxLength={24}
                          />
                        ) : (
                          <h3 className="profile-hub__name">{view.displayName}</h3>
                        )}
                        {editing ? (
                          <input
                            className="profile-hub__input"
                            value={draft.role}
                            onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                            maxLength={48}
                            placeholder={m.profile.rolePlaceholder}
                          />
                        ) : (
                          <p className="profile-hub__role">{view.role}</p>
                        )}
                        <p className="profile-hub__phone">{view.phoneMasked}</p>
                        {!editing && !profileSetupRequired ? (
                          <p className="profile-hub__region">
                            <UserRegionDisplay
                              country={view.country}
                              province={view.province}
                              location={view.location}
                              emptyLabel={m.userCardDefaults.location}
                            />
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {profileSetupRequired ? null : (
                    <section
                      className={`profile-hub__scores ${valuePanelClassName(
                        editing ? draft.valuePanelStyle : view.valuePanelStyle,
                      )}`}
                      aria-label={m.profile.scoresAria}
                    >
                      <div className="value-panel__head profile-hub__score-main">
                        <ECoinMark className="value-panel__mark" />
                        <ECoinDisplay value={view.value.totalValue} variant="hero" locale={locale} />
                      </div>
                      <div className="value-panel__metrics profile-hub__score-grid">
                        <span className="value-panel__chip">
                          {m.profile.network} <strong>{view.value.networkQuality}</strong>
                        </span>
                        <span className="value-panel__chip">
                          {m.profile.tags} <strong>{tagLevelName}</strong>
                        </span>
                        <span className="value-panel__chip">
                          {m.profile.tagScore} <strong>{view.value.tagScore}</strong>
                        </span>
                      </div>
                    </section>
                    )}

                    {editing || profileSetupRequired ? (
                      <div className="profile-hub__form">
                        <label>
                          {m.profile.bio}
                          <textarea
                            value={draft.bio}
                            onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                            rows={3}
                            maxLength={280}
                          />
                        </label>
                        <TagPresetPicker
                          value={draft.tagGroups}
                          onChange={(tagGroups) =>
                            setDraft({
                              ...draft,
                              tagGroups,
                              tagMeta: syncTagMeta(tagGroups, draft.tagMeta),
                            })
                          }
                        />
                        <CustomTagInput
                          value={draft.tagGroups}
                          onChange={(tagGroups) =>
                            setDraft({ ...draft, tagGroups, tagMeta: syncTagMeta(tagGroups, draft.tagMeta) })
                          }
                        />
                        <UserCardTagGroups
                          groups={draft.tagGroups}
                          tagMeta={draft.tagMeta}
                          className="profile-hub__tag-groups"
                          interactive
                          onRequestVerify={handleRequestVerify}
                        />
                        <ValuePanelStylePicker
                          value={draft.valuePanelStyle}
                          onChange={(valuePanelStyle) => setDraft({ ...draft, valuePanelStyle })}
                        />
                        <label>
                          {m.profile.country}
                          <input
                            value={draft.country}
                            onChange={(e) => setDraft({ ...draft, country: e.target.value })}
                            maxLength={32}
                          />
                        </label>
                        <label>
                          {m.profile.province}
                          <input
                            value={draft.province}
                            onChange={(e) => setDraft({ ...draft, province: e.target.value })}
                            maxLength={32}
                          />
                        </label>
                        <label>
                          {m.profile.city}
                          <input
                            value={draft.location}
                            onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                            maxLength={32}
                          />
                        </label>
                        <label>
                          {m.profile.scene}
                          <input
                            value={draft.scene}
                            onChange={(e) => setDraft({ ...draft, scene: e.target.value })}
                            maxLength={80}
                          />
                        </label>
                        <ProfileExtrasEditor
                          extras={draft.extras}
                          onChange={(extras) => setDraft({ ...draft, extras })}
                          avatar={draft.image}
                          defaultAvatar={defaultAvatarForUser(draft.userId, draft.displayName)}
                          onAvatarChange={(image) => setDraft({ ...draft, image })}
                        />
                      </div>
                    ) : (
                      <div className="profile-hub__body">
                        <p className="profile-hub__bio">{view.bio}</p>
                        <UserCardTagGroups
                          groups={view.tagGroups}
                          tagMeta={view.tagMeta}
                          className="profile-hub__tag-groups"
                          showSource
                        />
                        <div className="profile-hub__extras">
                          <ProfileExtrasView extras={view.extras} />
                        </div>
                        {view.scene.trim() ? (
                          <p className="profile-hub__meta">
                            <span className="profile-hub__meta-label">{m.profile.scene}</span>
                            {view.scene}
                          </p>
                        ) : null}
                      </div>
                    )}

                    {setupError ? (
                      <p className="profile-hub__setup-error" role="alert">
                        {setupError}
                      </p>
                    ) : null}

                    <footer className="profile-hub__footer">
                      {editing || profileSetupRequired ? (
                        <>
                          <button
                            type="button"
                            className="profile-hub__primary"
                            disabled={saving}
                            onClick={handleSave}
                          >
                            {profileSetupRequired ? m.profile.finishSetup : m.profile.save}
                          </button>
                          {!profileSetupRequired ? (
                            <button
                              type="button"
                              className="profile-hub__ghost"
                              onClick={() => {
                                if (user) void loadUserCardAsync(user, locale).then(setDraft)
                                setEditing(false)
                              }}
                            >
                              {m.profile.cancel}
                            </button>
                          ) : null}
                        </>
                      ) : (
                        <>
                          <button type="button" className="profile-hub__primary" onClick={() => setEditing(true)}>
                            {m.profile.edit}
                          </button>
                          <button type="button" className="profile-hub__ghost" onClick={() => void handleInvite()}>
                            {m.profile.inviteFriend}
                          </button>
                          <button type="button" className="profile-hub__ghost" onClick={() => void handleShare()}>
                            {m.profile.share}
                          </button>
                          <Link className="profile-hub__ghost profile-hub__link" href={`/u/${draft.userId}`}>
                            {m.social.profile.viewProfile}
                          </Link>
                        </>
                      )}
                    </footer>
                    {shareNote ? <p className="profile-hub__toast">{shareNote}</p> : null}
                  </motion.div>
                ) : null}

                {tab === 'messages' ? (
                  <motion.div
                    key="messages"
                    className="profile-hub__panel profile-hub__panel--dm"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <DmPanel activePeerId={activeDmPeerId} onActivePeerChange={setActiveDmPeerId} />
                  </motion.div>
                ) : null}

                {tab === 'network' ? (
                  <motion.div
                    key="network"
                    className="profile-hub__panel profile-hub__panel--network"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    {networkBootstrapping ? (
                      <NetworkListSkeleton />
                    ) : network.length === 0 ? (
                      <EmptyState
                        title={m.profile.networkEmptyTitle}
                        description={m.profile.networkEmpty}
                      >
                        <button type="button" className="profile-hub__primary" onClick={() => void handleInvite()}>
                          {m.profile.networkEmptyCta}
                        </button>
                        {shareNote ? <p className="profile-hub__toast">{shareNote}</p> : null}
                      </EmptyState>
                    ) : (
                      <ul className="profile-hub__network">
                        {network.map((link) => (
                          <li key={link.personId}>
                            <article className="profile-hub__network-card">
                              <button
                                type="button"
                                className="profile-hub__network-card-main"
                                onClick={() => {
                                  onSelectPerson(link.personId)
                                  onClose()
                                }}
                              >
                                <AvatarImage
                                  src={link.image}
                                  alt=""
                                  className="profile-hub__network-card-avatar"
                                />
                                <span className="profile-hub__network-card-copy">
                                  <span className="profile-hub__network-card-head">
                                    <span className="profile-hub__network-card-name">{link.name}</span>
                                    <span
                                      className={`profile-hub__network-chip${
                                        link.degree === 1 ? ' profile-hub__network-chip--direct' : ''
                                      }`}
                                    >
                                      {m.profile.degree(link.degree)}
                                    </span>
                                  </span>
                                  {link.role ? (
                                    <span className="profile-hub__network-card-role">{link.role}</span>
                                  ) : null}
                                </span>
                                <span className="profile-hub__network-card-aside">
                                  {link.valueHint != null ? (
                                    <span className="profile-hub__network-card-value">
                                      <ECoinMark variant="inline" />
                                      <ECoinDisplay
                                        value={link.valueHint}
                                        variant="inline"
                                        locale={locale}
                                      />
                                    </span>
                                  ) : null}
                                  {link.degree !== 1 ? (
                                    <ChevronRight
                                      size={16}
                                      strokeWidth={2}
                                      className="profile-hub__network-card-chevron"
                                      aria-hidden
                                    />
                                  ) : null}
                                </span>
                              </button>
                              {link.degree === 1 ? (
                                <>
                                  <button
                                    type="button"
                                    className="profile-hub__network-card-dm"
                                    onClick={() => startDm(link.personId)}
                                    aria-label={m.messages.networkDm}
                                  >
                                    <MessageSquare size={16} strokeWidth={2} aria-hidden />
                                  </button>
                                  <button
                                    type="button"
                                    className="profile-hub__network-card-dm"
                                    onClick={() => void handleRemoveFriend(link.personId, link.name)}
                                    aria-label={m.social.profile.removeFriend}
                                    title={m.social.profile.removeFriend}
                                  >
                                    <UserMinus size={16} strokeWidth={2} aria-hidden />
                                  </button>
                                </>
                              ) : null}
                            </article>
                          </li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                ) : null}
              </>
            )
  )

  if (isPage) {
    if (!showHub) return null
    return (
      <div className="eh-hub-page">
        <div className={hubClassName} aria-labelledby="profile-hub-title">
          {hubInner}
        </div>
      </div>
    )
  }

  return (
    <AnimatePresence>
      {showHub ? (
        <motion.div
          className="profile-hub-backdrop"
          data-h5-stack={h5Stack ? '' : undefined}
          initial={h5Stack ? { x: '100%' } : { opacity: 0 }}
          animate={h5Stack ? { x: 0 } : { opacity: 1 }}
          exit={
            h5Stack
              ? { x: '100%', transition: h5StackExitTransition }
              : { opacity: 0 }
          }
          transition={h5Stack ? h5StackEnterTransition : undefined}
          onClick={
            h5Stack
              ? undefined
              : () => {
                  if (!profileSetupRequired) handleClose()
                }
          }
        >
          <motion.div
            className={hubClassName}
            initial={h5Stack ? false : { opacity: 0, y: 18, scale: 0.98 }}
            animate={h5Stack ? undefined : { opacity: 1, y: 0, scale: 1 }}
            exit={h5Stack ? undefined : { opacity: 0, y: 12, scale: 0.99 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-hub-title"
          >
            {hubInner}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}