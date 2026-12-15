'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { api } from '@/api/http'
import { startVoiceRecording, type VoiceRecorder } from '@/lib/voiceRecorder'
import { House, MessageCircle, UserRound, Users } from 'lucide-react'
import { useLocale } from '@/context/LocaleContext'
import { useAuth } from '@/context/AuthContext'
import { fetchNotifications } from '@/api/social'
import { fetchFriendRequests } from '@/api/friendRequests'
import { fetchDmThreads } from '@/api/messages'
import { useToast } from '@/components/Toast'
import { EgohexLogo } from '@/components/EgohexLogo'
import { useH5Stack } from '@/hooks/useH5Stack'
import { isH5TabRoute } from '@/lib/h5Nav'
import './H5TabBar.css'

export function H5TabBar() {
  const h5 = useH5Stack()
  const pathname = usePathname() ?? '/'
  const router = useRouter()
  const { m, locale } = useLocale()
  const { toast } = useToast()
  const { user } = useAuth()
  const [unread, setUnread] = useState(0)
  const holdTimer = useRef<number | null>(null)
  const longPressed = useRef(false)
  const recorderRef = useRef<VoiceRecorder | null>(null)
  const releasedRef = useRef(false)
  const [holding, setHolding] = useState(false)
  const [transcribing, setTranscribing] = useState(false)

  useEffect(() => {
    if (!h5 || !isH5TabRoute(pathname) || !user) { setUnread(0); return }
    let active = true
    const load = () => {
      void Promise.all([
        fetchDmThreads().catch(() => ({ threads: [], requestCount: 0 })),
        fetchFriendRequests().catch(() => []),
        fetchNotifications().catch(() => []),
      ]).then(([dm, friendReqs, notices]) => {
        if (!active) return
        const dmUnread = dm.threads.reduce((n, t) => n + (t.unreadCount > 0 ? t.unreadCount : 0), 0)
        const friendPending = friendReqs.filter((r) => r.direction === 'incoming' && r.status === 'pending').length
        const noticeUnread = notices.filter((n) => !n.read && (n.type === 'post_like' || n.type === 'post_comment')).length
        setUnread(dmUnread + friendPending + noticeUnread)
      })
    }
    load()
    const timer = window.setInterval(load, 10_000)
    window.addEventListener('egohex:messages-updated', load)
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('egohex:messages-updated', load)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [user, pathname, h5])

  const clearHold = () => {
    if (holdTimer.current) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }

  useEffect(() => () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
    releasedRef.current = true
    recorderRef.current?.cancel()
    recorderRef.current = null
  }, [pathname])

  const startHold = () => {
    if (transcribing || holding) return
    longPressed.current = false
    releasedRef.current = false
    setHolding(true)
    clearHold()
    holdTimer.current = window.setTimeout(() => {
      longPressed.current = true
      void startVoiceRecording()
        .then((recorder) => {
          if (releasedRef.current) recorder.cancel()
          else recorderRef.current = recorder
        })
        .catch(() => {
          toast(m.agentInput.voiceFailed)
          setHolding(false)
        })
    }, 300)
  }

  const endHold = () => {
    clearHold()
    releasedRef.current = true
    setHolding(false)
    if (!longPressed.current) return
    const recorder = recorderRef.current
    recorderRef.current = null
    if (!recorder) return
    setTranscribing(true)
    void (async () => {
      try {
        const blob = await recorder.stop()
        const form = new FormData()
        form.append('file', blob, 'voice.wav')
        const res = await api<{ text: string }>('/api/asr/transcribe', { form })
        const text = res.text.trim()
        if (!text) return
        if (pathname === '/app') {
          window.dispatchEvent(new CustomEvent('egohex:voice-submit', { detail: text }))
        } else {
          sessionStorage.setItem('egohex:voice-query', text)
          router.push('/app')
        }
      } catch {
        toast(m.agentInput.voiceFailed)
      } finally {
        setTranscribing(false)
      }
    })()
  }

  if (!h5 || !isH5TabRoute(pathname)) return null

  const tabs = m.appTabs
  const feedActive = pathname === '/feed' || pathname.startsWith('/feed/')
  const searchActive = pathname === '/app'
  const networkActive = pathname === '/network' || pathname.startsWith('/network/')
  const messagesActive = pathname === '/messages' || pathname.startsWith('/messages/')
  const meActive = pathname === '/me' || pathname.startsWith('/me/')

  return (
    <nav className="h5-tab-bar" aria-label={tabs.aria}>
      <Link href="/feed" aria-current={feedActive ? 'page' : undefined} prefetch className={`h5-tab-bar__item${feedActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <House size={22} strokeWidth={1.5} />
        </span>
        <span className="h5-tab-bar__label">{tabs.feed}</span>
      </Link>
      <Link href="/network" aria-current={networkActive ? 'page' : undefined} prefetch className={`h5-tab-bar__item${networkActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <Users size={22} strokeWidth={1.5} />
        </span>
        <span className="h5-tab-bar__label">{tabs.network}</span>
      </Link>
      <Link
        href="/app"
        prefetch
        className={`h5-tab-bar__item h5-tab-bar__item--primary${searchActive ? ' is-active' : ''}${holding ? ' is-holding' : ''}`}
        aria-label={tabs.search}
        aria-current={searchActive ? 'page' : undefined}
        onPointerDown={startHold}
        onPointerUp={endHold}
        onPointerLeave={endHold}
        onPointerCancel={endHold}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (longPressed.current) {
            e.preventDefault()
            longPressed.current = false
          }
        }}
      >
        <span className="h5-tab-bar__icon" aria-hidden>
          <EgohexLogo size={26} />
        </span>
        <span className="h5-tab-bar__label">{tabs.search}</span>
        {holding || transcribing ? (
          <span className="h5-tab-bar__voice-pill">{transcribing ? (locale === 'zh' ? '识别中…' : 'Listening…') : (locale === 'zh' ? '松开填入' : 'Release to fill')}</span>
        ) : null}
      </Link>
      <Link href="/messages" aria-current={messagesActive ? 'page' : undefined} prefetch className={`h5-tab-bar__item${messagesActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <MessageCircle size={22} strokeWidth={1.5} />
        </span>
        <span className="h5-tab-bar__label">{tabs.messages}</span>
        {unread > 0 ? <span className="h5-tab-bar__badge">{unread > 99 ? '99+' : unread}</span> : null}
      </Link>
      <Link href="/me" aria-current={meActive ? 'page' : undefined} prefetch className={`h5-tab-bar__item${meActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <UserRound size={22} strokeWidth={1.5} />
        </span>
        <span className="h5-tab-bar__label">{tabs.me}</span>
      </Link>
    </nav>
  )
}