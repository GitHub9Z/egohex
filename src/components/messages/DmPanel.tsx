'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { fetchDmThread, sendDmMessage } from '@/api/messages'
import { respondDmRequest, setBlocked } from '@/api/social'
import { AvatarImage } from '@/components/AvatarImage'
import { EmptyState } from '@/components/EmptyState'
import { H5StackBack } from '@/components/H5StackBack'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { useH5Stack } from '@/hooks/useH5Stack'
import { track } from '@/lib/analytics'
import { consumeDmDraft } from '@/lib/dmDeepLink'
import { isH5Viewport } from '@/lib/h5Nav'
import { mergeThreadMessages } from '@/lib/dmTimeline'
import type { DmAccess, DmMessage, InboxThread } from '@/types/messages'
import { DmComposer } from './DmComposer'
import { DmInbox, type DmInboxProps, type DmSelection } from './DmInbox'
import { DmChatHeadSkeleton, DmThreadSkeleton } from './DmSkeletons'
import { DmTimeline } from './DmTimeline'
import { useInbox } from './useInbox'
import './DmPanel.css'

const DM_TYPING_DELAY_MS = 450
const DM_POLL_MS = 3_000

export function DmPanel(props: DmSelection) {
  const { user } = useAuth()
  return user ? <UserInbox key={user.id} {...props} userId={user.id} /> : null
}

function UserInbox({ userId, ...props }: DmSelection & { userId: string }) {
  const inbox = useInbox(userId, Boolean(props.activePeerId))
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const key = JSON.stringify(props.activePeerId)
  // Each conversation owns its pending requests and optimistic messages.
  const setInput = useCallback((value: string | ((old: string) => string)) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: typeof value === 'function' ? value(prev[key] ?? '') : value,
    }))
  }, [key])
  return (
    <Conversation key={key} {...props} {...inbox} input={drafts[key] ?? ''} setInput={setInput} />
  )
}

type ConversationProps = DmInboxProps & {
  input: string
  setInput: (value: string | ((old: string) => string)) => void
}

function Conversation({ input, setInput, ...inbox }: ConversationProps) {
  const { activePeerId, onActivePeerChange, items, loadInbox } = inbox
  const { user } = useAuth()
  const { m } = useLocale()
  const dm = m.messages

  const [access, setAccess] = useState<DmAccess>('open')
  const [responding, setResponding] = useState(false)
  const [messages, setMessages] = useState<DmMessage[]>([])
  const [peerName, setPeerName] = useState('')
  const [peerImage, setPeerImage] = useState('')
  const [threadError, setThreadError] = useState<string | null>(null)
  const [loadingThread, setLoadingThread] = useState(Boolean(activePeerId))
  const [peerTyping, setPeerTyping] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const feedRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const threadPollingRef = useRef(false)
  // Polling must not replace an in-flight send or a newer send response.
  const sendVersion = useRef(0)
  const sendingRef = useRef(false)
  const lastMessageId = useRef<string | null>(null)
  const aiReplyPendingRef = useRef(0)
  const [sending, setSending] = useState(false)
  const h5Stack = useH5Stack()

  const finishAiReplyWait = useCallback(() => {
    if (aiReplyPendingRef.current > 0) aiReplyPendingRef.current -= 1
    if (aiReplyPendingRef.current <= 0) {
      aiReplyPendingRef.current = 0
      setPeerTyping(false)
    }
  }, [])

  const startAiReplyWait = useCallback(() => {
    aiReplyPendingRef.current += 1
    setPeerTyping(true)
  }, [])

  const loadThread = useCallback(
    (peerId: string, silent = false) => {
      if (silent && threadPollingRef.current) return
      const version = sendVersion.current
      if (sendingRef.current) return
      threadPollingRef.current = true
      if (!silent) setLoadingThread(true)
      if (!silent) setError(null)
      void fetchDmThread(peerId)
        .then(({ peer, messages: list, access: nextAccess }) => {
          if (version !== sendVersion.current) return
          setThreadError(null)
          setAccess(nextAccess)
          setPeerName(peer.name)
          setPeerImage(peer.image)
          setMessages((prev) => mergeThreadMessages(list, prev))
          const last = list.at(-1)?.id ?? null
          if (!silent || lastMessageId.current !== last) {
            lastMessageId.current = last
            loadInbox(true)
          }
        })
        .catch((e) => {
          if (silent) return
          loadInbox(true)
          setThreadError(e instanceof Error ? e.message : dm.loadFailed)
        })
        .finally(() => {
          threadPollingRef.current = false
          if (!silent) setLoadingThread(false)
          if (!silent) setPeerTyping(false)
        })
    },
    [dm.loadFailed, loadInbox],
  )

  useEffect(() => {
    if (!activePeerId) return
    loadThread(activePeerId)
    // 从博客「咨询/应征」跳来时带了预填文字
    const draft = consumeDmDraft(activePeerId)
    if (draft) setInput((cur) => cur || draft)
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadThread(activePeerId, true)
    }, DM_POLL_MS)
    const refresh = () => {
      if (document.visibilityState === 'visible') loadThread(activePeerId, true)
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(poll)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [activePeerId, loadThread, setInput])

  useEffect(() => {
    if (activePeerId && !isH5Viewport()) inputRef.current?.focus()
  }, [activePeerId, h5Stack])

  useEffect(() => {
    const el = feedRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages, loadingThread, peerTyping])

  const scrollFeedToEnd = useCallback(() => {
    const el = feedRef.current
    if (!el) return
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight
    })
  }, [])

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    vv.addEventListener('resize', scrollFeedToEnd)
    return () => vv.removeEventListener('resize', scrollFeedToEnd)
  }, [scrollFeedToEnd])

  // 输入框换行会压缩消息区。只在原本已靠底时跟随，避免打断翻阅历史消息。
  useEffect(() => {
    const feed = feedRef.current
    if (!feed) return
    let height = feed.clientHeight
    const observer = new ResizeObserver(() => {
      const next = feed.clientHeight
      if (next < height && feed.scrollHeight - feed.scrollTop - height <= 4) {
        feed.scrollTop = feed.scrollHeight
      }
      height = next
    })
    observer.observe(feed)
    return () => observer.disconnect()
  }, [])

  const handleSend = () => {
    if (!activePeerId || !input.trim() || !user || sending || loadingThread || composerLocked) return
    const text = input.trim()
    const optId = `opt-${Date.now()}`
    const optimistic: DmMessage = {
      id: optId,
      senderId: user.id,
      body: text,
      createdAt: new Date().toISOString(),
    }

    setError(null)
    sendVersion.current++
    sendingRef.current = true
    setSending(true)
    setInput('')
    setMessages((prev) => [...prev, optimistic])
    let typingShown = false
    const typingTimer = window.setTimeout(() => {
      typingShown = true
      startAiReplyWait()
    }, DM_TYPING_DELAY_MS)

    track('dm.message')
    void sendDmMessage(activePeerId, text)
      .then(({ message, reply, access: nextAccess }) => {
        setAccess(nextAccess)
        setMessages((prev) => {
          const base = prev.filter((m) => m.id !== optId)
          return reply ? [...base, message, reply] : [...base, message]
        })
        loadInbox(true)
      })
      .catch((e) => {
        setMessages((prev) => prev.filter((m) => m.id !== optId))
        // 发送失败把文字还给输入框，避免用户重打
        setInput((cur) => cur || text)
        setError(e instanceof Error ? e.message : dm.sendFailed)
      })
      .finally(() => {
        window.clearTimeout(typingTimer)
        if (typingShown) finishAiReplyWait()
        sendingRef.current = false
        setSending(false)
      })
  }

  const activeThread = items?.find((t): t is InboxThread => t.kind === 'direct' && t.peerId === activePeerId)
  const sd = m.social.dm

  const respond = async (action: 'accept' | 'ignore' | 'block') => {
    if (!activePeerId) return
    setResponding(true)
    setError(null)
    try {
      if (action === 'block') await setBlocked(activePeerId, true)
      else await respondDmRequest(activePeerId, action)
      if (action === 'accept') {
        setAccess('open')
        loadInbox(true)
      } else {
        onActivePeerChange(null)
        loadInbox(true)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : dm.loadFailed)
    } finally {
      setResponding(false)
    }
  }

  const accessHint =
    access === 'incoming_pending'
      ? sd.incomingHint
      : access === 'outgoing_pending'
        ? sd.outgoingHint
        : access === 'none'
          ? sd.coldHint
          : access === 'blocked'
            ? sd.blockedHint
            : null
  const composerLocked = Boolean(threadError) || access === 'incoming_pending' || access === 'outgoing_pending' || access === 'blocked'

  return (
    <div className={`dm-shell${activePeerId ? ' dm-shell--detail' : ''}`}>
      <DmInbox {...inbox} />

      <main className={`dm-chat${activePeerId ? ' dm-chat--open' : ''}`}>
        {!activePeerId ? (
          <div className="dm-chat__placeholder dm-chat__placeholder--desktop">
            <MessageBubbleIcon />
            <p className="dm-chat__placeholder-title">{dm.selectConversation}</p>
            {dm.selectConversationLead ? (
              <p className="dm-chat__placeholder-lead">{dm.selectConversationLead}</p>
            ) : null}
          </div>
        ) : (
          <>
            {h5Stack ? (
              <header className="page-shell__bar page-shell__bar--h5 dm-chat__app-nav">
                <span className="page-shell__h5-edge">
                  <H5StackBack onClick={() => onActivePeerChange(null)} label={m.nav.back} />
                </span>
                <h2 className="page-shell__h5-title">{peerName}</h2>
                <span className="page-shell__h5-edge" />
              </header>
            ) : (
              <header className="dm-chat__head">
                <button
                  type="button"
                  className="dm-chat__back"
                  aria-label={dm.back}
                  onClick={() => onActivePeerChange(null)}
                >
                  <ChevronLeft size={20} strokeWidth={2} aria-hidden />
                </button>
                {loadingThread && messages.length === 0 ? (
                  <DmChatHeadSkeleton compact={false} />
                ) : (
                  <>
                    <AvatarImage src={peerImage} alt="" className="dm-chat__head-avatar" />
                    <span className="dm-chat__head-text">
                      <span className="dm-chat__head-name">{peerName}</span>
                    </span>
                  </>
                )}
              </header>
            )}

            <div className="dm-chat__feed" ref={feedRef} aria-live="polite">
              {peerName && !threadError && !loadingThread && messages.length > 0 && (
                <div className="dm-chat__identity">
                  <AvatarImage src={peerImage} alt="" className="dm-chat__portrait" />
                  <strong>{peerName}</strong>
                  {activeThread?.role && <span>{activeThread.role}</span>}
                </div>
              )}
              {loadingThread && messages.length === 0 ? <DmThreadSkeleton /> : null}
              {threadError && !loadingThread && (
                <EmptyState compact description={threadError}>
                  <button type="button" onClick={() => loadThread(activePeerId)}>{m.social.common.retry}</button>
                </EmptyState>
              )}
              {!threadError && !loadingThread && messages.length === 0 ? (
                <EmptyState compact description={dm.noMessagesYet} />
              ) : null}
              <DmTimeline messages={messages} userId={user?.id} peerName={peerName} />
              {peerTyping ? (
                <div className="dm-bubble-row dm-bubble-row--theirs" aria-live="polite">
                  <div className="dm-bubble dm-bubble--theirs dm-bubble--typing">
                    <span className="dm-typing">
                      <span />
                      <span />
                      <span />
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            {error ? (
              <p className="dm-panel__error dm-chat__error" role="alert">
                {error}
              </p>
            ) : null}

            {accessHint ? (
              <div className="dm-access" role="status">
                <p>{accessHint}</p>
                {access === 'incoming_pending' ? (
                  <div className="dm-access__actions">
                    <button type="button" className="dm-access__primary" disabled={responding} onClick={() => void respond('accept')}>
                      {sd.accept}
                    </button>
                    <button type="button" className="dm-access__ghost" disabled={responding} onClick={() => void respond('ignore')}>
                      {sd.ignore}
                    </button>
                    <button type="button" className="dm-access__ghost dm-access__ghost--danger" disabled={responding} onClick={() => void respond('block')}>
                      {m.social.profile.block}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <DmComposer
              input={input}
              setInput={setInput}
              onSend={handleSend}
              sendDisabled={sending || loadingThread || composerLocked}
              placeholder={activeThread?.lastBody ? dm.inputPlaceholder : dm.inputPlaceholderCold(peerName)}
              sendAria={dm.sendAria}
              inputRef={inputRef}
              h5Stack={h5Stack}
              onInputFocus={h5Stack ? scrollFeedToEnd : undefined}
            />
          </>
        )}
      </main>
    </div>
  )
}

function MessageBubbleIcon() {
  return (
    <svg className="dm-chat__placeholder-icon" width="40" height="40" viewBox="0 0 40 40" aria-hidden>
      <path
        fill="currentColor"
        fillOpacity="0.12"
        d="M8 10a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4h-9.8L12 32v-4H12a4 4 0 0 1-4-4V10Z"
      />
    </svg>
  )
}
