import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import {
  buildShareText,
  buildUserCardView,
  buildUserNetwork,
  loadUserCard,
  saveUserCard,
} from '@/lib/userCard'
import { TagPresetPicker } from '@/components/TagPresetPicker'
import { UserCardTagGroups } from '@/components/UserCardTagGroups'
import type { UserCard } from '@/types/userCard'
import { formatTotalValue } from '@/types/value'
import './UserProfileHub.css'

type HubTab = 'card' | 'network'

type UserProfileHubProps = {
  open: boolean
  initialTab: HubTab
  onClose: () => void
  onSelectPerson: (personId: string) => void
}

export function UserProfileHub({ open, initialTab, onClose, onSelectPerson }: UserProfileHubProps) {
  const { user, updateProfile } = useAuth()
  const [tab, setTab] = useState<HubTab>(initialTab)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<UserCard | null>(null)
  const [shareNote, setShareNote] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setTab(initialTab)
      setEditing(false)
      setShareNote(null)
    }
  }, [open, initialTab])

  useEffect(() => {
    if (!user || !open) return
    setDraft(loadUserCard(user))
  }, [user, open])

  const view = useMemo(() => {
    if (!user || !draft) return null
    return buildUserCardView(user, draft)
  }, [user, draft])

  const network = useMemo(() => (user ? buildUserNetwork(user.id) : []), [user])

  const handleSave = useCallback(() => {
    if (!draft || !user) return
    const saved = saveUserCard(draft)
    if (saved.displayName !== user.displayName) {
      updateProfile({ displayName: saved.displayName })
    }
    setDraft(saved)
    setEditing(false)
  }, [draft, user, updateProfile])

  const handleShare = useCallback(async () => {
    if (!view) return
    const text = buildShareText(view)
    try {
      await navigator.clipboard.writeText(text)
      setShareNote('已复制名片文案与链接')
    } catch {
      setShareNote('无法写入剪贴板，请手动复制')
    }
    window.setTimeout(() => setShareNote(null), 2400)
  }, [view])

  return (
    <AnimatePresence>
      {open && user && view && draft ? (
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
            <header className="profile-hub__head">
              <h2 id="profile-hub-title">我的身份</h2>
              <button type="button" className="profile-hub__close" onClick={onClose} aria-label="关闭">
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
                我的名片
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'network'}
                className={`profile-hub__tab${tab === 'network' ? ' is-active' : ''}`}
                onClick={() => setTab('network')}
              >
                我的人脉
              </button>
            </div>

            {tab === 'card' ? (
              <motion.div
                key="card"
                className="profile-hub__panel"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                <div className="profile-hub__hero">
                  <img src={draft.image} alt="" className="profile-hub__avatar" />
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
                        placeholder="一句话角色"
                      />
                    ) : (
                      <p className="profile-hub__role">{view.role}</p>
                    )}
                    <p className="profile-hub__phone">{view.phoneMasked}</p>
                  </div>
                </div>

                <section className="profile-hub__scores" aria-label="价值分数">
                  <div className="profile-hub__score-main">
                    <span>总价值</span>
                    <strong>{formatTotalValue(view.value.totalValue)}</strong>
                  </div>
                  <div className="profile-hub__score-grid">
                    <span>
                      人脉 <strong>{view.value.networkQuality}</strong>
                    </span>
                    <span>
                      标签 <strong>{view.value.tagLevelName}</strong>
                    </span>
                    <span>
                      标签分 <strong>{view.value.tagScore}</strong>
                    </span>
                  </div>
                </section>

                {editing ? (
                  <div className="profile-hub__form">
                    <label>
                      简介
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
                      城市
                      <input
                        value={draft.location}
                        onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                        maxLength={32}
                      />
                    </label>
                    <label>
                      适合场景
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
                        保存名片
                      </button>
                      <button
                        type="button"
                        className="profile-hub__ghost"
                        onClick={() => {
                          setDraft(loadUserCard(user))
                          setEditing(false)
                        }}
                      >
                        取消
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="profile-hub__primary" onClick={() => setEditing(true)}>
                        编辑名片
                      </button>
                      <button type="button" className="profile-hub__ghost" onClick={() => void handleShare()}>
                        分享
                      </button>
                    </>
                  )}
                </footer>
                {shareNote ? <p className="profile-hub__toast">{shareNote}</p> : null}
              </motion.div>
            ) : (
              <motion.div
                key="network"
                className="profile-hub__panel profile-hub__panel--list"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                <p className="profile-hub__list-hint">一度与二层关系（演示数据），点按可在球面上查看对方名片。</p>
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
                        <img src={link.image} alt="" />
                        <span className="profile-hub__network-body">
                          <span className="profile-hub__network-name">{link.name}</span>
                          <span className="profile-hub__network-role">{link.role}</span>
                          <span className="profile-hub__network-meta">
                            {link.relation} · {link.degree} 度
                            {link.valueHint != null ? ` · 价值 ${formatTotalValue(link.valueHint)}` : ''}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}