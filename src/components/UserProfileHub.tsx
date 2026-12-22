import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, Search } from 'lucide-react'
import { NetworkGathering } from './NetworkGathering'
import { AppHeader } from '@/components/AppHeader'
import { BackButton } from '@/components/BackButton'
import { H5StackBack } from '@/components/H5StackBack'
import Link from 'next/link'
import { copyText } from '@/lib/clipboard'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useH5Stack } from '@/hooks/useH5Stack'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { UserRegionDisplay } from '@/components/UserRegionDisplay'
import {
  buildShareText,
  buildUserCardView,
  peopleToNetworkLinks,
  loadUserCardAsync,
  saveUserCardAsync,
} from '@/lib/userCard'
import { AvatarImage } from '@/components/AvatarImage'
import { CompactSettings } from '@/components/settings/CompactSettings'
import { Select } from '@/components/ui/Select'
import { ProfileAgentGuide } from '@/components/profile/ProfileAgentGuide'
import type { ProfileGuideDraft } from '@/lib/profileGuideSteps'
import type { HubTab } from '@/types/profileHub'
import type { Person } from '@/types/person'
import type { UserCard } from '@/types/userCard'
import { regionFilled } from '@/lib/userRegion'
import { pinyin } from 'pinyin-pro'
import { IndexBar } from 'antd-mobile'
import { RegionPicker } from '@/components/RegionPicker'
import { createInviteLink } from '@/api/invite'
import { uploadImage } from '@/api/social'
import { MeAppHome } from '@/components/MeAppHome'
import { useToast } from '@/components/Toast'
import { EmptyState } from '@/components/EmptyState'
import { MePageSkeleton, NetworkListSkeleton } from '@/components/skeletons/PageSkeletons'
import { DmPanel } from '@/components/messages/DmPanel'
import { RichText } from '@/components/RichText'
import { bioFirstLine } from '@/lib/bioDisplay'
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
  return card.displayName.trim().length >= 1 && card.bio.trim().length >= 1 && regionFilledOnCard(card)
}

function SettingsPanel({ onClose, h5Stack }: { onClose: () => void; h5Stack: boolean }) {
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
        <CompactSettings />
      </div>
    </>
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
  profileSetupRequired = false,
  onProfileSetupComplete,
  initialEditing = false,
  onClose,
  onSelectPerson,
}: UserProfileHubProps) {
  const router = useRouter()
  const { user, updateProfile } = useAuth()
  const { locale, m } = useLocale()
  const { toast } = useToast()
  const [tab, setTab] = useState<HubTab>(initialTab)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<UserCard | null>(null)
  const [setupError, setSetupError] = useState<string | null>(null)
  const [overlayPeerId, setActiveDmPeerId] = useState<string | null>(null)
  const [networkQuery, setNetworkQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const wasOpenRef = useRef(false)

  const settingsOnly = tab === 'settings' && !user
  const isPage = variant === 'page'
  const activeDmPeerId = isPage ? initialDmPeerId : overlayPeerId
  const showHub = isPage ? settingsOnly || Boolean(user) : open && (settingsOnly || Boolean(user))
  const h5Stack = useH5Stack()
  const showSectionTabs = !profileSetupRequired && !isPage
  const hubTitle = profileSetupRequired
    ? m.profile.onboardingTitle
    : editing && isPage
      ? m.profile.edit
      : isPage
        ? (tab === 'card' ? m.appTabs.me : hubTabTitle(tab, m.profile))
        : m.profile.title

  const changePeer = useCallback((peer: string | null) => {
    if (isPage) {
      const href = peer ? '/messages?peer=' + encodeURIComponent(peer) : '/messages'
      if (peer && !initialDmPeerId) router.push(href)
      else router.replace(href)
    } else {
      setActiveDmPeerId(peer)
    }
  }, [initialDmPeerId, isPage, router])

  const handleClose = useCallback(() => {
    setActiveDmPeerId(null)
    onClose()
  }, [onClose])

  const cancelEditing = useCallback(() => {
    if (user) void loadUserCardAsync(user, locale).then(setDraft)
    setEditing(false)
  }, [user, locale])

  useEscapeKey(showHub && !profileSetupRequired, handleClose)
  useBodyScrollLock(showHub && !isPage)

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setTab(profileSetupRequired ? 'card' : initialTab)
      setActiveDmPeerId(null)
      setEditing(initialEditing && !profileSetupRequired)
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
    if (isPage || !open || !initialDmPeerId) return
    setTab('messages')
    setActiveDmPeerId(initialDmPeerId)
    onDmPeerConsumed?.()
  }, [isPage, open, initialDmPeerId, onDmPeerConsumed])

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
    if (!user || draft?.userId !== user.id) return null
    return buildUserCardView(user, draft, locale)
  }, [user, draft, locale])

  const cardReady = Boolean(user && draft && view)

  const network = useMemo(
    () => (user ? peopleToNetworkLinks(networkPeople, locale) : []),
    [user, networkPeople, locale],
  )

  const filteredNetwork = useMemo(() => {
    const q = networkQuery.trim().toLowerCase()
    if (!q) return network
    return network.filter(
      (link) => link.name.toLowerCase().includes(q) || link.subtitle.toLowerCase().includes(q),
    )
  }, [network, networkQuery])

  const networkGroups = useMemo(() => {
    const groups = new Map<string, (typeof network)[number][]>()
    for (const link of filteredNetwork) {
      const initial = pinyin(link.name, { pattern: 'first', toneType: 'none', type: 'array' })[0] ?? ''
      const letter = /^[a-z]$/i.test(initial) ? initial.toUpperCase() : '#'
      const list = groups.get(letter) ?? []
      list.push(link)
      groups.set(letter, list)
    }
    return [...groups.keys()]
      .sort((a, b) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
      .map((letter) => ({
        letter,
        items: (groups.get(letter) ?? []).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN')),
      }))
  }, [filteredNetwork])


  const handleGuideComplete = useCallback(
    (guide: ProfileGuideDraft) => {
      if (!draft || !user) return
      setSetupError(null)
      const merged: UserCard = {
        ...draft,
        displayName: guide.displayName,
        bio: guide.bio,
        country: guide.country,
        province: guide.province,
        location: guide.location,
        updatedAt: new Date().toISOString(),
      }
      return saveUserCardAsync(merged)
        .then((saved) => {
          if (saved.displayName !== user.displayName) {
            updateProfile({ displayName: saved.displayName })
          }
          setDraft(saved)
          onProfileSetupComplete?.()
          if (!isPage) handleClose()
        })
        .catch((e) => {
          setSetupError(e instanceof Error ? e.message : m.profile.saveFailed)
          throw e
        })
    },
    [draft, user, updateProfile, onProfileSetupComplete, handleClose, isPage, m.profile.saveFailed],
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
          if (!isPage) handleClose()
          return
        }
        setEditing(false)
        if (isPage) router.push('/me')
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
    isPage,
    router,
  ])

  const pickAvatar = useCallback(() => {
    if (uploadingAvatar) return
    avatarInputRef.current?.click()
  }, [uploadingAvatar])

  const replaceAvatar = useCallback(
    async (file: File | undefined) => {
      if (!file || !draft || !user || uploadingAvatar) return
      setUploadingAvatar(true)
      try {
        const uploaded = await uploadImage(file, 'avatar')
        const next: UserCard = {
          ...draft,
          image: uploaded.url,
          updatedAt: new Date().toISOString(),
        }
        const saved = await saveUserCardAsync(next)
        setDraft(saved)
        toast('头像已更新')
      } catch (e) {
        toast(e instanceof Error ? e.message : m.profile.saveFailed)
      } finally {
        setUploadingAvatar(false)
        if (avatarInputRef.current) avatarInputRef.current.value = ''
      }
    },
    [draft, user, uploadingAvatar, toast, m.profile.saveFailed],
  )

  const handleInvite = useCallback(async () => {
    try {
      const { url } = await createInviteLink()
      await copyText(url)
      toast(m.profile.inviteCopied)
    } catch (e) {
      const detail = e instanceof Error ? e.message : ''
      toast(detail ? `${m.profile.inviteFailed}（${detail}）` : m.profile.inviteFailed)
    }
  }, [m.profile.inviteCopied, m.profile.inviteFailed, toast])

  const handleShare = useCallback(async () => {
    if (!view) return
    const text = buildShareText(view, locale)
    try {
      await copyText(text)
      toast(m.profile.shareCopied)
    } catch {
      toast(m.profile.shareFailed)
    }
  }, [view, locale, m.profile.shareCopied, m.profile.shareFailed, toast])

  const hubClassName = `profile-hub${tab === 'messages' ? ' profile-hub--messaging' : ''}${
    tab === 'messages' && activeDmPeerId ? ' profile-hub--dm-detail' : ''
  }${tab === 'network' ? ' profile-hub--network' : ''}${isPage ? ' profile-hub--route' : ''}`

  const hubInner = (
            settingsOnly ? (
              <SettingsPanel onClose={handleClose} h5Stack={h5Stack} />
            ) : (
              <>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  aria-hidden
                  tabIndex={-1}
                  onChange={(e) => void replaceAvatar(e.target.files?.[0])}
                />
                {isPage && h5Stack && tab === 'messages' && activeDmPeerId ? null : (
                <header
                  className={`profile-hub__head${
                    h5Stack && !profileSetupRequired && !isPage ? ' profile-hub__head--h5' : ''
                  }${isPage && h5Stack ? ' profile-hub__head--route' : ''}`}
                >
                  {isPage ? (
                    (tab !== 'settings' && !editing) || profileSetupRequired ? null : (
                      <BackButton
                        onClick={
                          editing
                            ? () => {
                                cancelEditing()
                                router.push('/me')
                              }
                            : tab === 'settings'
                              ? () => router.push('/me')
                              : handleClose
                        }
                        label={m.nav.back}
                        className="profile-hub__back"
                      />
                    )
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
                )}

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
                    <CompactSettings />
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
                        if (!isPage) handleClose()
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
                      avatarBusy={uploadingAvatar}
                      onChangeAvatar={pickAvatar}
                      onInvite={() => void handleInvite()}
                      onShare={() => void handleShare()}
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
                      <button
                        type="button"
                        className="profile-hub__avatar-btn"
                        aria-label="更换头像"
                        disabled={uploadingAvatar}
                        onClick={pickAvatar}
                      >
                        <AvatarImage
                          src={draft.image}
                          alt={view.displayName}
                          className="profile-hub__avatar"
                        />
                      </button>
                      <div className="profile-hub__identity">
                        {editing ? (
                          <input
                            className="profile-hub__input profile-hub__input--title"
                            aria-label={m.profile.displayNameLabel}
                            value={draft.displayName}
                            onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                            maxLength={24}
                          />
                        ) : (
                          <h3 className="profile-hub__name">{view.displayName}</h3>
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


                    {editing || profileSetupRequired ? (
                      <div className="profile-hub__form">
                        <section className="profile-hub__form-section">
                          <p className="profile-hub__form-title">{m.profile.bio}</p>
                          <label>
                            <textarea
                              aria-label={m.profile.bio}
                              value={draft.bio}
                              onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                              rows={3}
                              maxLength={3000}
                            />
                          </label>
                        </section>

                        <section className="profile-hub__form-section">
                          <p className="profile-hub__form-title">{m.profile.formLocation}</p>
                          <label>
                            国家 / 地区
                            <Select
                              value={draft.country || '中国'}
                              options={['中国', '中国香港', '中国澳门', '中国台湾', '美国', '加拿大', '英国', '法国', '德国', '日本', '韩国', '新加坡', '澳大利亚', '新西兰', '其他'].map((c) => ({ value: c, label: c }))}
                              onChange={(country) => setDraft({ ...draft, country, province: '', location: '' })}
                              ariaLabel="国家或地区"
                            />
                          </label>
                          {(draft.country || '中国') === '中国' ? (
                            <RegionPicker
                              province={draft.province}
                              location={draft.location}
                              onChange={(province, location) =>
                                setDraft({ ...draft, country: '中国', province, location })
                              }
                            />
                          ) : (
                            <label>
                              城市
                              <input
                                value={draft.location}
                                onChange={(e) => setDraft({ ...draft, province: '', location: e.target.value })}
                                maxLength={32}
                                placeholder="填写城市"
                              />
                            </label>
                          )}
                        </section>

                      </div>
                    ) : (
                      <div className="profile-hub__body">
                        <RichText className="profile-hub__bio" text={bioFirstLine(view.bio)} />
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
                            disabled={saving || !draft.displayName.trim()}
                            onClick={handleSave}
                          >
                            {profileSetupRequired ? m.profile.finishSetup : m.profile.save}
                          </button>
                          {!profileSetupRequired ? (
                            <button
                              type="button"
                              className="profile-hub__ghost"
                              disabled={saving}
                              onClick={() => {
                                cancelEditing()
                                if (isPage) router.replace('/me')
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
                  </motion.div>
                ) : null}

                {tab === 'messages' ? (
                  <motion.div
                    key="messages"
                    className="profile-hub__panel profile-hub__panel--dm"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <DmPanel activePeerId={activeDmPeerId} onActivePeerChange={changePeer} />
                  </motion.div>
                ) : null}

                {tab === 'network' ? (
                  <motion.div
                    key="network"
                    className="profile-hub__panel profile-hub__panel--network"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <div className="gather-bar">
                      <label className="profile-hub__network-search">
                        <Search size={16} aria-hidden />
                        <input
                          value={networkQuery}
                          onChange={(e) => setNetworkQuery(e.target.value)}
                          placeholder={m.profile.networkSearch}
                          aria-label={m.profile.networkSearch}
                        />
                      </label>
                      {user && (
                        <NetworkGathering key={user.id} userId={user.id} select={onSelectPerson} invite={handleInvite} />
                      )}
                    </div>
                    {networkBootstrapping ? (
                      <NetworkListSkeleton />
                    ) : filteredNetwork.length === 0 ? (
                      <EmptyState
                        title={networkQuery ? m.profile.networkNoMatch : m.profile.networkEmptyTitle}
                        description={networkQuery ? '' : m.profile.networkEmpty}
                      >
                        <button type="button" className="profile-hub__primary" onClick={() => void handleInvite()}>
                          {m.profile.networkEmptyCta}
                        </button>
                          </EmptyState>
                    ) : (
                      <div className="profile-hub__network-scroll">
                        <IndexBar className="profile-hub__index-bar">
                        {networkGroups.map((group) => (
                          <IndexBar.Panel key={group.letter} index={group.letter} title={group.letter}>
                            <ul className="profile-hub__network">
                              {group.items.map((link) => (
                                <li key={link.personId}>
                                  <button
                                    type="button"
                                    className="profile-hub__network-card-main"
                                    onClick={() => onSelectPerson(link.personId)}
                                  >
                                    <AvatarImage
                                      src={link.image}
                                      alt=""
                                      className="profile-hub__network-card-avatar"
                                    />
                                    <span className="profile-hub__network-card-copy">
                                      <span className="profile-hub__network-card-head">
                                        <span className="profile-hub__network-card-name">{link.name}</span>
                                        {link.degree > 1 ? (
                                          <span className="profile-hub__network-chip profile-hub__network-chip--indirect">
                                            {m.profile.indirectConnection}
                                          </span>
                                        ) : null}
                                      </span>
                                      {link.subtitle ? <span className="profile-hub__network-card-role">{link.subtitle}</span> : null}
                                    </span>
                                    <span className="profile-hub__network-card-aside">
                                      <ChevronRight
                                        size={16}
                                        strokeWidth={2}
                                        className="profile-hub__network-card-chevron"
                                        aria-hidden
                                      />
                                    </span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </IndexBar.Panel>
                        ))}
                        </IndexBar>
                      </div>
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
        {!h5Stack && <AppHeader />}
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
