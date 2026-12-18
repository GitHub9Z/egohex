'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useH5Stack } from '@/hooks/useH5Stack'
import { useLocale } from '@/context/LocaleContext'
import { isH5TabRoute } from '@/lib/h5Nav'
import { uiSession } from '@/lib/uiSession'
import './ModuleTour.css'

const PENDING_KEY = 'egohex:show-module-tour'
const SEEN_KEY = 'egohex:module-tour-seen'

const TOUR_STEPS = ['feed', 'network', 'search', 'messages', 'me'] as const
type TourStepId = (typeof TOUR_STEPS)[number]

const STEP_HREF: Record<TourStepId, string> = {
  feed: '/feed',
  network: '/network',
  search: '/app',
  messages: '/messages',
  me: '/me',
}

type Hole = { top: number; left: number; width: number; height: number }

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1')
  } catch {
    /* ignore */
  }
  uiSession.removeItem(PENDING_KEY)
}

function hasSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return false
  }
}

function pathMatchesStep(pathname: string, stepId: TourStepId): boolean {
  const href = STEP_HREF[stepId]
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function ModuleTour() {
  const h5 = useH5Stack()
  const pathname = usePathname() ?? '/'
  const router = useRouter()
  const { m } = useLocale()
  const copy = m.moduleTour
  const [open, setOpen] = useState(false)
  const [stepIndex, setStepIndex] = useState(0)
  const [hole, setHole] = useState<Hole | null>(null)
  const activeRef = useRef(false)

  const stepId = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0]
  const stepCopy = copy.steps[stepId]
  const isLast = stepIndex >= TOUR_STEPS.length - 1
  const onStepPage = pathMatchesStep(pathname, stepId)

  useBodyScrollLock(open)

  useEffect(() => {
    if (!h5 || !isH5TabRoute(pathname)) return
    if (uiSession.getItem(PENDING_KEY) !== '1') return
    if (hasSeen()) {
      uiSession.removeItem(PENDING_KEY)
      return
    }
    // 路由随步骤切换时不要重置步数，否则会一直卡在第 1 步
    if (activeRef.current) {
      setOpen(true)
      return
    }
    activeRef.current = true
    setStepIndex(0)
    setOpen(true)
  }, [h5, pathname])

  const measure = useCallback(() => {
    if (!open) return
    const el = document.querySelector<HTMLElement>(`[data-tour="${stepId}"]`)
    if (!el) {
      setHole(null)
      return
    }
    const rect = el.getBoundingClientRect()
    const pad = 6
    setHole({
      top: rect.top - pad,
      left: rect.left - pad,
      width: rect.width + pad * 2,
      height: rect.height + pad * 2,
    })
  }, [open, stepId])

  useLayoutEffect(() => {
    measure()
  }, [measure, pathname, onStepPage])

  useEffect(() => {
    if (!open) return
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onResize, true)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onResize, true)
    }
  }, [open, measure])

  useEffect(() => {
    if (!open || onStepPage) return
    router.push(STEP_HREF[stepId])
  }, [open, stepId, onStepPage, router])

  // 等目标页渲染后再量一次高亮，避免切页瞬间错位
  useEffect(() => {
    if (!open || !onStepPage) return
    const id = window.requestAnimationFrame(() => measure())
    return () => window.cancelAnimationFrame(id)
  }, [open, onStepPage, stepId, measure])

  const finish = () => {
    markSeen()
    activeRef.current = false
    setOpen(false)
    setHole(null)
  }

  const goNext = () => {
    if (isLast) {
      finish()
      return
    }
    setStepIndex((i) => i + 1)
  }

  if (!open) return null

  const tipStyle = hole
    ? { bottom: Math.max(12, window.innerHeight - hole.top + 12) }
    : undefined

  return (
    <div className="module-tour" role="dialog" aria-modal="true" aria-labelledby="module-tour-title">
      <div className="module-tour__scrim" aria-hidden />
      {hole ? (
        <div
          className="module-tour__hole"
          style={{
            top: hole.top,
            left: hole.left,
            width: hole.width,
            height: hole.height,
          }}
          aria-hidden
        />
      ) : null}
      <div className="module-tour__card" style={tipStyle}>
        <p className="module-tour__progress">
          {copy.progress(stepIndex + 1, TOUR_STEPS.length)}
        </p>
        <h2 id="module-tour-title" className="module-tour__title">
          {stepCopy.title}
        </h2>
        <p className="module-tour__body">{stepCopy.body}</p>
        <div className="module-tour__actions">
          <button type="button" className="module-tour__ghost" onClick={finish}>
            {copy.skip}
          </button>
          <button type="button" className="module-tour__primary" onClick={goNext}>
            {isLast ? copy.done : copy.next}
          </button>
        </div>
      </div>
    </div>
  )
}
