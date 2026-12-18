import { uiSession } from '@/lib/uiSession'

const KEY = 'egohex:feed-scroll'

export type FeedScrollRestore = {
  top: number
  postId?: string
}

/** 进入博客详情前记住信息流滚动位置与帖子 id；返回时消费一次 */
export function saveFeedScroll(postId?: string) {
  if (typeof window === 'undefined') return
  if (!window.location.pathname.startsWith('/feed')) return
  const scroller = document.querySelector('.page-shell__scroll')
  if (!(scroller instanceof HTMLElement)) return
  const payload: FeedScrollRestore = {
    top: Math.max(0, Math.round(scroller.scrollTop)),
    ...(postId ? { postId } : {}),
  }
  uiSession.setItem(KEY, JSON.stringify(payload))
}

export function clearFeedScroll() {
  uiSession.removeItem(KEY)
}

export function takeFeedScroll(): FeedScrollRestore | null {
  const raw = uiSession.getItem(KEY)
  uiSession.removeItem(KEY)
  if (raw == null) return null
  try {
    const parsed = JSON.parse(raw) as FeedScrollRestore
    if (parsed && typeof parsed.top === 'number' && Number.isFinite(parsed.top)) {
      return {
        top: Math.max(0, Math.round(parsed.top)),
        ...(typeof parsed.postId === 'string' && parsed.postId ? { postId: parsed.postId } : {}),
      }
    }
  } catch {
    const n = Number(raw)
    if (Number.isFinite(n)) return { top: Math.max(0, Math.round(n)) }
  }
  return null
}
