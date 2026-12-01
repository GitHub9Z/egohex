import { AnimatePresence, motion } from 'framer-motion'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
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
import { UserCardTagGroups } from '@/components/UserCardTagGroups'
import type { HubTab } from '@/types/profileHub'
import type { Person } from '@/types/person'
import type { UserCard } from '@/types/userCard'
import { formatTotalValue } from '@/types/value'
import { fetchVibeConfig } from '@/lib/vibeClient'
import { createInviteLink } from '@/api/invite'
import './UserProfileHub.css'

type UserProfileHubProps = {
  open: boolean
  initialTab: HubTab
  networkPeople?: Person[]
  onClose: () => void
  onSelectPerson: (personId: string) => void
}

function SettingsPanel({
  onClose,
  vibePageEnabled,
  vibeLinkLabel,
}: {
  onClose: () => void
  vibePageEnabled: boolean
  vibeLinkLabel: string
}) {
  const { m } = useLocale()
  return (
    <>
      <header className="profile-hub__head">
        <h2 id="profile-hub-title">{m.profile.tabSettings}</h2>
        <button type="button" className="profile-hub__close" onClick={onClose} aria-label={m.profile.close}>
          ✕
        </button>
      </header>
      <div className="profile-hub__panel profile-hub__panel--settings">
        <p className="profile-hub__settings-title">{m.profile.settingsLanguageTitle}</p>
        <p className="profile-hub__settings-hint">{m.profile.settingsLanguageHint}</p>
        <LanguagePicker variant="panel" />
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

export function UserProfileHub({
  open,
  initialTab,
  networkPeople = [],
  onClose,
  onSelectPerson,
}: UserProfileHubProps) {
  const { user, updateProfile } = useAuth()
  const { locale, m } = useLocale()
  const [tab, setTab] = useState<HubTab>(initialTab)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<UserCard | null>(null)
  const [shareNote, setShareNote] = useState<string | null>(null)
  const [vibePageEnabled, setVibePageEnabled] = useState(false)

  const settingsOnly = tab === 'settings' && !user

  useEffect(() => {
    void fetchVibeConfig().then((c) => setVibePageEnabled(c.enabled))
  }, [])

  useEffect(() => {
    if (open) {
      setTab(initialTab)
      setEditing(false)
      setShareNote(null)
    }
  }, [open, initialTab])

  useEffect(() => {
    if (!user || !open || settingsOnly) return
    let active = true
    void loadUserCardAsync(user, locale).then((card) => {
      if (active) setDraft(card)
    })
    return () => {
      active = false
    }
  }, [user, open, locale, settingsOnly])

  const view = useMemo(() => {
    if (!user || !draft) return null
    return buildUserCardView(user, draft, locale)
  }, [user, draft, locale])

  const network = useMemo(
    () => (user ? peopleToNetworkLinks(networkPeople, locale) : []),
    [user, networkPeople, locale],
  )

  const tagLevelName = view ? m.value.tagLevels[view.value.tagLevel] : ''

  const handleSave = useCallback(() => {
    if (!draft || !user) return
    void saveUserCardAsync(draft).then((saved) => {
      if (saved.displayName !== user.displayName) {
        updateProfile({ displayName: saved.displayName })
      }
      setDraft(saved)
      setEditing(false)
    })
  }, [draft, user, updateProfile])

  const handleInvite = useCallback(async () => {
    try {
      const { url } = await createInviteLink()
      await navigator.clipboard.writeText(url)
      setShareNote(m.profile.inviteCopied)
    } catch (e) {
      const detail = e instanceof Error ? e.message : ''
      setShareNote(detail ? `${m.profile.inviteFailed}（${detail}）` : m.profile.inviteFailed)
    }
    window.setTimeout(() => setShareNote(null), 2800)
  }, [m.profile.inviteCopied, m.profile.inviteFailed])

  const handleShare = useCallback(async () => {
    if (!view) return
    const text = buildShareText(view, locale)
    try {
      await navigator.clipboard.writeText(text)
      setShareNote(m.profile.shareCopied)
    } catch {
      setShareNote(m.profile.shareFailed)
    }
    window.setTimeout(() => setShareNote(null), 2400)
  }, [view, locale, m.profile.shareCopied, m.profile.shareFailed])

  const showIdentity = Boolean(user && view && draft) && !settingsOnly

  return (
    <AnimatePresence>
      {open && (settingsOnly || showIdentity) ? (
        <motion.div
          className="profile-hub-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="profile-hub"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.99 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-labelledby="profile-hub-title"
          >
            {settingsOnly ? (
              <SettingsPanel
                onClose={onClose}
                vibePageEnabled={vibePageEnabled}
                vibeLinkLabel={m.vibe.openFromSettings}
              />
            ) : (
              <>
                <header className="profile-hub__head">
                  <h2 id="profile-hub-title">{m.profile.title}</h2>
                  <button
                    type="button"
                    className="profile-hub__close"
                    onClick={onClose}
                    aria-label={m.profile.close}
                  >
                    ✕
                  </button>
                </header>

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
                    aria-selected={tab === 'settings'}
                    className={`profile-hub__tab${tab === 'settings' ? ' is-active' : ''}`}
                    onClick={() => setTab('settings')}
                  >
                    {m.profile.tabSettings}
                  </button>
                </div>

                {tab === 'settings' ? (
                  <div className="profile-hub__panel profile-hub__panel--settings">
                    <p className="profile-hub__settings-title">{m.profile.settingsLanguageTitle}</p>
                    <p className="profile-hub__settings-hint">{m.profile.settingsLanguageHint}</p>
                    <LanguagePicker variant="panel" />
                    <SettingsExtras vibePageEnabled={vibePageEnabled} vibeLinkLabel={m.vibe.openFromSettings} />
                  </div>
                ) : null}

                {tab === 'card' && view && draft ? (
                  <motion.div
                    key="card"
                    className="profile-hub__panel"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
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
                      </div>
                    </div>

                    <section className="profile-hub__scores" aria-label={m.profile.scoresAria}>
                      <div className="profile-hub__score-main">
                        <span>{m.profile.totalValue}</span>
                        <strong>{formatTotalValue(view.value.totalValue, locale)}</strong>
                      </div>
                      <div className="profile-hub__score-grid">
                        <span>
                          {m.profile.network} <strong>{view.value.networkQuality}</strong>
                        </span>
                        <span>
                          {m.profile.tags} <strong>{tagLevelName}</strong>
                        </span>
                        <span>
                          {m.profile.tagScore} <strong>{view.value.tagScore}</strong>
                        </span>
                      </div>
                    </section>

                    {editing ? (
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
                          onChange={(tagGroups) => setDraft({ ...draft, tagGroups })}
                        />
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
                      </div>
                    ) : (
                      <div className="profile-hub__body">
                        <p className="profile-hub__bio">{view.bio}</p>
                        <UserCardTagGroups groups={view.tagGroups} className="profile-hub__tag-groups" />
                        <p className="profile-hub__meta">
                          {view.location} · {view.scene}
                        </p>
                      </div>
                    )}

                    <footer className="profile-hub__footer">
                      {editing ? (
                        <>
                          <button type="button" className="profile-hub__primary" onClick={handleSave}>
                            {m.profile.save}
                          </button>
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
                        </>
                      )}
                    </footer>
                    {shareNote ? <p className="profile-hub__toast">{shareNote}</p> : null}
                  </motion.div>
                ) : null}

                {tab === 'network' ? (
                  <motion.div
                    key="network"
                    className="profile-hub__panel profile-hub__panel--list"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <p className="profile-hub__list-hint">{m.profile.networkHint}</p>
                    {network.length === 0 ? (
                      <p className="profile-hub__list-hint">{m.profile.networkEmpty}</p>
                    ) : (
                      <ul className="profile-hub__network">
                        {network.map((link) => (
                          <li key={link.personId}>
                            <button
                              type="button"
                              className="profile-hub__network-row"
                              onClick={() => {
                                onSelectPerson(link.personId)
                                onClose()
                              }}
                            >
                              <AvatarImage src={link.image} alt={link.name} />
                              <span className="profile-hub__network-body">
                                <span className="profile-hub__network-name">{link.name}</span>
                                <span className="profile-hub__network-role">{link.role}</span>
                                <span className="profile-hub__network-meta">
                                  {link.relation} · {m.profile.degree(link.degree)}
                                  {link.valueHint != null
                                    ? ` · ${m.profile.value} ${formatTotalValue(link.valueHint, locale)}`
                                    : ''}
                                </span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                ) : null}
              </>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}