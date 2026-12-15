'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { ArrowUp, ChevronLeft, Loader2, Mic } from 'lucide-react'
import { api } from '@/api/http'
import { fetchDmThread, fetchDmThreads, sendDmMessage } from '@/api/messages'
import { track } from '@/lib/analytics'
import { fetchDmRequests, respondDmRequest, setBlocked, fetchNotifications } from '@/api/social'
import type { ClientNotification } from '@/types/notification'
import { fetchFriendRequests, respondFriendRequest, type FriendRequestItem } from '@/api/friendRequests'
import { consumeDmDraft } from '@/lib/dmDeepLink'
import { H5StackBack } from '@/components/H5StackBack'
import { AvatarImage } from '@/components/AvatarImage'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { useH5Stack } from '@/hooks/useH5Stack'
import { focusInputSmooth } from '@/lib/focusInputSmooth'
import { startVoiceRecording, type VoiceRecorder } from '@/lib/voiceRecorder'
import { EmptyState } from '@/components/EmptyState'
import { DmChatHeadSkeleton, DmInboxSkeleton, DmThreadSkeleton } from '@/components/messages/DmSkeletons'
import { mergeThreadMessages } from '@/lib/dmTimeline'
import { dmInboxPreview } from '@/lib/dmInboxPreview'
import type { DmAccess, DmIncomingRequest, DmMessage, DmThread } from '@/types/messages'
import './DmPanel.css'

const DM_TYPING_DELAY_MS = 450
const DM_POLL_MS = 3_000

type DmPanelProps = {
  activePeerId: string | null
  onActivePeerChange: (peerId: string | null) => void
}

function formatClock(iso: string, locale: string) {
  try {
    return new Date(iso).toLocaleTimeString(locale === 'zh' ? 'zh-CN' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function dayKey(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

const DM_STAMP_GAP_MS = 5 * 60 * 1000

function shouldShowMessageStamp(prev: DmMessage | null, curr: DmMessage, locale: string): boolean {
  if (!prev) return true
  const gap = Date.parse(curr.createdAt) - Date.parse(prev.createdAt)
  if (gap >= DM_STAMP_GAP_MS) return true
  return formatClock(prev.createdAt, locale) !== formatClock(curr.createdAt, locale)
}

function formatDaySeparator(iso: string, locale: string, labels: { today: string; yesterday: string }) {
  const d = new Date(iso)
  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startThat = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const diff = (startToday.getTime() - startThat.getTime()) / 86400000
  if (diff === 0) return labels.today
  if (diff === 1) return labels.yesterday
  return d.toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    weekday: 'short',
  })
}

export function DmPanel(props: DmPanelProps) {
  const { user } = useAuth()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const key = JSON.stringify([user?.id, props.activePeerId])
  // Each conversation owns its pending requests and optimistic messages.
  const setInput = useCallback((value: string | ((old: string) => string)) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: typeof value === 'function' ? value(prev[key] ?? '') : value,
    }))
  }, [key])
  return <Conversation key={key} {...props} input={drafts[key] ?? ''} setInput={setInput} />
}

function Conversation({ activePeerId, onActivePeerChange, input, setInput }: DmPanelProps & {
  input: string
  setInput: (value: string | ((old: string) => string)) => void
}) {
  const { user } = useAuth()
  const { locale, m } = useLocale()
  const dm = m.messages

  const [threads, setThreads] = useState<DmThread[]>([])
  const [requests, setRequests] = useState<DmIncomingRequest[]>([])
  const [friendRequests, setFriendRequests] = useState<FriendRequestItem[]>([])
  const [socialNotices, setSocialNotices] = useState<ClientNotification[]>([])
  const [access, setAccess] = useState<DmAccess>('open')
  const [responding, setResponding] = useState(false)
  const [messages, setMessages] = useState<DmMessage[]>([])
  const [peerName, setPeerName] = useState('')
  const [peerImage, setPeerImage] = useState('')
  const [loadingInbox, setLoadingInbox] = useState(true)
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

  const loadInbox = useCallback((silent = false) => {
    if (!silent) setLoadingInbox(true)
    void fetchFriendRequests()
      .then((list) => setFriendRequests(list.filter((r) => r.direction === 'incoming' && r.status === 'pending')))
      .catch(() => {})
    void fetchNotifications()
      .then((list) => setSocialNotices(list.filter((n) => n.type === 'post_like' || n.type === 'post_comment').slice(0, 20)))
      .catch(() => {})
    void fetchDmThreads()
      .then(({ threads: list, requestCount }) => {
        setThreads(list)
        if (requestCount > 0) {
          void fetchDmRequests().then(setRequests).catch(() => {})
        } else {
          setRequests([])
        }
      })
      .catch((e) => {
        if (!silent) setError(e instanceof Error ? e.message : dm.loadFailed)
      })
      .finally(() => {
        if (!silent) setLoadingInbox(false)
      })
  }, [dm.loadFailed])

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
            window.dispatchEvent(new Event('egohex:messages-updated'))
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
    if (!user) return
    if (activePeerId) return
    loadInbox()
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadInbox(true)
    }, 4_000)
    return () => window.clearInterval(poll)
  }, [user, loadInbox, activePeerId])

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
    if (activePeerId && !h5Stack) inputRef.current?.focus()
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

  const timeline = useMemo(() => {
    const items: (
      | { kind: 'day'; key: string; label: string }
      | { kind: 'msg'; msg: DmMessage; showStamp: boolean }
    )[] = []
    let lastDay = ''
    let prevMsg: DmMessage | null = null
    for (const msg of messages) {
      const dk = dayKey(msg.createdAt)
      if (dk !== lastDay) {
        lastDay = dk
        items.push({
          kind: 'day',
          key: dk,
          label: formatDaySeparator(msg.createdAt, locale, { today: dm.today, yesterday: dm.yesterday }),
        })
        prevMsg = null
      }
      items.push({
        kind: 'msg',
        msg,
        showStamp: shouldShowMessageStamp(prevMsg, msg, locale),
      })
      prevMsg = msg
    }
    return items
  }, [messages, locale, dm.today, dm.yesterday])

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

  const respondToFriend = async (id: string, action: 'accept' | 'reject') => {
    setResponding(true)
    setError(null)
    try {
      await respondFriendRequest(id, action)
      window.dispatchEvent(new Event('egohex:messages-updated'))
      loadInbox(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : dm.loadFailed)
    } finally {
      setResponding(false)
    }
  }

  const activeThread = threads.find((t) => t.peerId === activePeerId)
  const sd = m.social.dm

  const respond = async (action: 'accept' | 'ignore' | 'block') => {
    if (!activePeerId) return
    setResponding(true)
    setError(null)
    try {
      if (action === 'block') await setBlocked(activePeerId, true)
      else await respondDmRequest(activePeerId, action)
      setRequests((list) => list.filter((r) => r.peerId !== activePeerId))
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
      <aside className="dm-inbox" aria-label={dm.inboxAria}>

        {error && !activePeerId ? (
          <p className="dm-panel__error" role="alert">
            {error}
          </p>
        ) : null}
        {loadingInbox && threads.length === 0 ? <DmInboxSkeleton /> : null}
        <ul className="dm-inbox__list">
          {socialNotices.length ? (
            <li>
              <a className="dm-inbox__row" href="/notifications">
                <span className="dm-inbox__avatar-wrap">
                  <span className="dm-inbox__notice-icon">♥</span>
                  {socialNotices.some((n) => !n.read) ? <span className="dm-inbox__dot" aria-hidden /> : null}
                </span>
                <span className="dm-inbox__row-body">
                  <span className="dm-inbox__row-top">
                    <span className="dm-inbox__name">赞和评论</span>
                    <span className="dm-inbox__time">{socialNotices.filter((n) => !n.read).length || ''}</span>
                  </span>
                  <span className="dm-inbox__preview">{socialNotices[0]?.text || '有人赞了或评论了你的博客'}</span>
                </span>
              </a>
            </li>
          ) : null}

          {friendRequests.map((r) => (
            <li key={r.id}>
              <div className="dm-inbox__row">
                <span className="dm-inbox__avatar-wrap">
                  <AvatarImage src={r.person.image} alt="" className="dm-inbox__avatar" />
                  <span className="dm-inbox__dot" aria-hidden />
                </span>
                <span className="dm-inbox__row-body">
                  <span className="dm-inbox__row-top"><span className="dm-inbox__name">{r.person.name}</span></span>
                  <span className="dm-inbox__preview">{r.referral ? '人脉引荐申请' : '请求添加你为好友'}</span>
                  <span className="dm-inbox__actions">
                    <button type="button" disabled={responding} onClick={() => void respondToFriend(r.id, 'accept')}>通过</button>
                    <button type="button" disabled={responding} onClick={() => void respondToFriend(r.id, 'reject')}>婉拒</button>
                  </span>
                </span>
              </div>
            </li>
          ))}

          {requests.map((r) => (
            <li key={r.peerId}>
              <button
                type="button"
                className={`dm-inbox__row${r.peerId === activePeerId ? ' is-active' : ''}`}
                onClick={() => onActivePeerChange(r.peerId)}
              >
                <span className="dm-inbox__avatar-wrap">
                  <AvatarImage src={r.image} alt="" className="dm-inbox__avatar" />
                  <span className="dm-inbox__dot" aria-hidden />
                </span>
                <span className="dm-inbox__row-body">
                  <span className="dm-inbox__row-top"><span className="dm-inbox__name">{r.name}</span></span>
                  <span className="dm-inbox__preview">{dmInboxPreview(r.body)}</span>
                </span>
              </button>
            </li>
          ))}

          {threads.map((t) => {
            const active = t.peerId === activePeerId
            return (
              <li key={t.peerId}>
                <button
                  type="button"
                  className={`dm-inbox__row${active ? ' is-active' : ''}`}
                  onClick={() => onActivePeerChange(t.peerId)}
                >
                  <span className="dm-inbox__avatar-wrap">
                    <AvatarImage src={t.image} alt="" className="dm-inbox__avatar" />
                    {t.unreadCount > 0 ? <span className="dm-inbox__dot" aria-hidden /> : null}
                  </span>
                  <span className="dm-inbox__row-body">
                    <span className="dm-inbox__row-top">
                      <span className="dm-inbox__name">{t.name}</span>
                      {t.access === 'outgoing_pending' ? <span className="dm-inbox__pending">{sd.pendingTag}</span> : null}
                      {t.lastAt ? <span className="dm-inbox__time">{formatClock(t.lastAt, locale)}</span> : null}
                    </span>
                    <span className="dm-inbox__preview">
                      {t.lastBody ? dmInboxPreview(t.lastBody) : dm.noMessagesYet}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        {!loadingInbox && threads.length === 0 && requests.length === 0 && friendRequests.length === 0 && socialNotices.length === 0 ? (
          <EmptyState
            compact
            className="dm-inbox__empty"
            title={dm.emptyLead ? dm.emptyTitle : undefined}
            description={dm.emptyLead || dm.emptyTitle}
          />
        ) : null}
      </aside>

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
              {loadingThread && messages.length === 0 ? <DmThreadSkeleton /> : null}
              {threadError && !loadingThread && (
                <EmptyState compact description={threadError}>
                  <button type="button" onClick={() => loadThread(activePeerId)}>{m.social.common.retry}</button>
                </EmptyState>
              )}
              {!threadError && !loadingThread && messages.length === 0 ? (
                <EmptyState compact description={dm.noMessagesYet} />
              ) : null}
              {timeline.map((item) =>
                item.kind === 'day' ? (
                  <DaySeparator key={item.key} label={item.label} />
                ) : (
                  <Bubble
                    key={item.msg.id}
                    msg={item.msg}
                    mine={item.msg.senderId === user?.id}
                    peerName={peerName}
                    clock={formatClock(item.msg.createdAt, locale)}
                    iso={item.msg.createdAt}
                    showStamp={item.showStamp}
                  />
                ),
              )}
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

            <ComposerBar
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

function DaySeparator({ label }: { label: string }) {
  return (
    <div className="dm-chat__day" role="separator">
      <span>{label}</span>
    </div>
  )
}

function Bubble({
  msg,
  mine,
  peerName,
  clock,
  iso,
  showStamp,
}: {
  msg: DmMessage
  mine: boolean
  peerName: string
  clock: string
  iso: string
  showStamp: boolean
}) {
  const { m } = useLocale()
  return (
    <div className="dm-bubble-block">
      {showStamp ? (
        <p className="dm-chat__stamp">
          <time dateTime={iso}>{clock}</time>
        </p>
      ) : null}
      <div className={`dm-bubble-row${mine ? ' dm-bubble-row--mine' : ' dm-bubble-row--theirs'}`}>
        <div className={`dm-bubble${mine ? ' dm-bubble--mine' : ' dm-bubble--theirs'}`}>
          <p className="dm-bubble__text">{msg.body}</p>
          {!mine ? <span className="dm-bubble__sr-only">{peerName}</span> : null}
        </div>
      </div>
      {msg.ai ? (
        <span className={`dm-bubble__ai dm-bubble__ai--${mine ? 'mine' : 'theirs'}`}>
          {m.messages.aiGenerated}
        </span>
      ) : null}
    </div>
  )
}

function ComposerBar({
  input,
  setInput,
  onSend,
  sendDisabled = false,
  placeholder,
  sendAria,
  inputRef,
  h5Stack = false,
  onInputFocus,
}: {
  input: string
  setInput: (v: string) => void
  onSend: () => void
  sendDisabled?: boolean
  placeholder: string
  sendAria: string
  inputRef: RefObject<HTMLTextAreaElement | null>
  h5Stack?: boolean
  onInputFocus?: () => void
}) {
  const { m } = useLocale()
  const [voice, setVoice] = useState<'idle' | 'recording' | 'transcribing'>('idle')
  const recorderRef = useRef<VoiceRecorder | null>(null)

  useEffect(() => () => {
    recorderRef.current?.cancel()
    recorderRef.current = null
  }, [])

  const toggleVoice = async () => {
    if (voice === 'transcribing') return
    if (voice === 'recording') {
      const recorder = recorderRef.current
      recorderRef.current = null
      if (!recorder) return
      setVoice('transcribing')
      try {
        const blob = await recorder.stop()
        const form = new FormData()
        form.append('file', blob, 'voice.wav')
        const res = await api<{ text: string }>('/api/asr/transcribe', { form })
        const text = res.text.trim()
        if (text) setInput(input ? `${input} ${text}` : text)
        window.setTimeout(() => inputRef.current?.focus(), 80)
      } catch {
        /* 没听清或录音取消时静默 */
      } finally {
        setVoice('idle')
      }
      return
    }
    try {
      recorderRef.current = await startVoiceRecording()
      setVoice('recording')
    } catch {
      setVoice('idle')
    }
  }

  return (
    <div className="dm-composer">
      <ComposerInput
        inputRef={inputRef}
        input={input}
        setInput={setInput}
        placeholder={placeholder}
        onSend={onSend}
        h5Stack={h5Stack}
        onInputFocus={onInputFocus}
      />
      <button
        type="button"
        className={`dm-composer__voice${voice === 'recording' ? ' is-recording' : ''}`}
        disabled={sendDisabled || voice === 'transcribing'}
        aria-label={voice === 'recording' ? '结束语音输入' : '语音输入'}
        title={voice === 'recording' ? '结束语音输入' : '语音输入'}
        onClick={() => void toggleVoice()}
      >
        {voice === 'transcribing' ? <Loader2 size={16} className="feed-pull__spin" /> : <Mic size={17} />}
      </button>
      <button
        type="button"
        className="dm-composer__send"
        disabled={!input.trim() || sendDisabled}
        aria-label={sendAria}
        title={m.messages.send}
        onClick={onSend}
      >
        <ArrowUp size={18} strokeWidth={2.25} aria-hidden />
      </button>
    </div>
  )
}

function ComposerInput({
  inputRef,
  input,
  setInput,
  placeholder,
  onSend,
  h5Stack = false,
  onInputFocus,
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>
  input: string
  setInput: (v: string) => void
  placeholder: string
  onSend: () => void
  h5Stack?: boolean
  onInputFocus?: () => void
}) {
  return (
    <textarea
      ref={inputRef}
      className="dm-composer__input"
      rows={1}
      value={input}
      onChange={(e) => setInput(e.target.value)}
      onFocus={(e) => {
        if (h5Stack) {
          onInputFocus?.()
        } else {
          focusInputSmooth(e.currentTarget)
        }
      }}
      placeholder={placeholder}
      maxLength={2000}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault()
          onSend()
        }
      }}
    />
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