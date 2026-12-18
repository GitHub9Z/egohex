'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { uiSession } from '@/lib/uiSession'
import { api } from '@/api/http'
import { startVoiceRecording, type VoiceRecorder } from '@/lib/voiceRecorder'
import { House, Mail, Search, UserRound, Users } from 'lucide-react'
import { useLocale } from '@/context/LocaleContext'
import { useInboxUnread } from '@/hooks/useInboxUnread'
import { useToast } from '@/components/Toast'
import { useH5Stack } from '@/hooks/useH5Stack'
import { isH5TabRoute } from '@/lib/h5Nav'
import './H5TabBar.css'

export function H5TabBar() {
  const h5 = useH5Stack()
  const pathname = usePathname() ?? '/'
  const router = useRouter()
  const { m, locale } = useLocale()
  const { toast } = useToast()
  const unread = useInboxUnread(h5 && isH5TabRoute(pathname))
  const holdTimer = useRef<number | null>(null)
  const longPressed = useRef(false)
  const holdArmed = useRef(false)
  const recorderRef = useRef<VoiceRecorder | null>(null)
  const releasedRef = useRef(false)
  const originRef = useRef<{ x: number; y: number } | null>(null)
  const [holding, setHolding] = useState(false)
  const [transcribing, setTranscribing] = useState(false)

  const clearHold = () => {
    if (holdTimer.current) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }

  const cancelHold = () => {
    clearHold()
    holdArmed.current = false
    originRef.current = null
    if (!longPressed.current) {
      releasedRef.current = true
      setHolding(false)
      recorderRef.current?.cancel()
      recorderRef.current = null
    }
  }

  useEffect(() => () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
    releasedRef.current = true
    recorderRef.current?.cancel()
    recorderRef.current = null
  }, [pathname])

  const startHold = (e: ReactPointerEvent<HTMLAnchorElement>) => {
    if (transcribing || holding) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // 锁住指针，避免手指微移触发浏览器拖链接 / leave 打断
    e.currentTarget.setPointerCapture?.(e.pointerId)
    longPressed.current = false
    holdArmed.current = true
    releasedRef.current = false
    originRef.current = { x: e.clientX, y: e.clientY }
    setHolding(true)
    clearHold()
    holdTimer.current = window.setTimeout(() => {
      if (!holdArmed.current || releasedRef.current) return
      longPressed.current = true
      void startVoiceRecording()
        .then((recorder) => {
          if (releasedRef.current) recorder.cancel()
          else recorderRef.current = recorder
        })
        .catch(() => {
          toast(m.agentInput.voiceFailed)
          setHolding(false)
          holdArmed.current = false
        })
    }, 320)
  }

  const moveHold = (e: ReactPointerEvent<HTMLAnchorElement>) => {
    if (!holdArmed.current || longPressed.current || !originRef.current) return
    const dx = e.clientX - originRef.current.x
    const dy = e.clientY - originRef.current.y
    // 明显滑动则取消长按，交给页面滚动，避免和拖拽抢手势
    if (dx * dx + dy * dy > 100) cancelHold()
  }

  const endHold = (e?: ReactPointerEvent<HTMLAnchorElement>) => {
    if (e?.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    clearHold()
    holdArmed.current = false
    originRef.current = null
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
          uiSession.setItem('egohex:voice-query', text)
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
      <Link href="/feed" data-tour="feed" aria-current={feedActive ? 'page' : undefined} prefetch className={`h5-tab-bar__item${feedActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <House size={25} strokeWidth={1.8} />
        </span>
        <span className="h5-tab-bar__label">{tabs.feed}</span>
      </Link>
      <Link href="/network" data-tour="network" aria-current={networkActive ? 'page' : undefined} prefetch className={`h5-tab-bar__item${networkActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <Users size={25} strokeWidth={1.8} />
        </span>
        <span className="h5-tab-bar__label">{tabs.network}</span>
      </Link>
      <Link
        href="/app"
        data-tour="search"
        prefetch
        draggable={false}
        className={`h5-tab-bar__item h5-tab-bar__item--primary${searchActive ? ' is-active' : ''}${holding ? ' is-holding' : ''}`}
        aria-label={tabs.search}
        aria-current={searchActive ? 'page' : undefined}
        onPointerDown={startHold}
        onPointerMove={moveHold}
        onPointerUp={endHold}
        onPointerCancel={endHold}
        onDragStart={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (longPressed.current) {
            e.preventDefault()
            longPressed.current = false
          }
        }}
      >
        <span className="h5-tab-bar__icon" aria-hidden>
          <Search size={25} strokeWidth={1.8} />
        </span>
        <span className="h5-tab-bar__label">{tabs.search}</span>
        {holding || transcribing ? (
          <span className="h5-tab-bar__voice-pill">{transcribing ? (locale === 'zh' ? '识别中…' : 'Listening…') : (locale === 'zh' ? '松开填入' : 'Release to fill')}</span>
        ) : null}
      </Link>
      <Link href="/messages" data-tour="messages" aria-label={unread ? `${tabs.messages} · ${m.messages.unread(unread)}` : tabs.messages} aria-current={messagesActive ? 'page' : undefined} prefetch className={`h5-tab-bar__item${messagesActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <Mail size={25} strokeWidth={1.8} />
        </span>
        <span className="h5-tab-bar__label">{tabs.messages}</span>
        {unread > 0 ? <span className="h5-tab-bar__badge">{unread > 99 ? '99+' : unread}</span> : null}
      </Link>
      <Link href="/me" data-tour="me" aria-current={meActive ? 'page' : undefined} prefetch className={`h5-tab-bar__item${meActive ? ' is-active' : ''}`}>
        <span className="h5-tab-bar__icon" aria-hidden>
          <UserRound size={25} strokeWidth={1.8} />
        </span>
        <span className="h5-tab-bar__label">{tabs.me}</span>
      </Link>
    </nav>
  )
}