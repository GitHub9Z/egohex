import { uiSession } from '@/lib/uiSession'

const KEY = 'egohex:feed-scroll'

/** 进入博客详情前记住信息流滚动位置；返回时消费一次 */
export function saveFeedScroll() {
  if (typeof window === 'undefined') return
  if (!window.location.pathname.startsWith('/feed')) return
  const scroller = document.querySelector('.page-shell__scroll')
  if (!(scroller instanceof HTMLElement)) return
  uiSession.setItem(KEY, String(Math.max(0, Math.round(scroller.scrollTop))))
}

export function takeFeedScroll(): number | null {
  const raw = uiSession.getItem(KEY)
  uiSession.removeItem(KEY)
  if (raw == null) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}
