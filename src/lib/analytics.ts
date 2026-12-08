import { loadStoredToken } from '@/lib/authStorage'

let lastPageview = ''

/** 轻量埋点：失败静默，不阻塞任何交互 */
export function track(type: string, meta?: Record<string, unknown>) {
  if (typeof window === 'undefined') return
  const token = loadStoredToken()
  try {
    void fetch('/api/track', {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        type,
        path: `${window.location.pathname}${window.location.search}`,
        meta,
      }),
    })
  } catch {
    // 埋点失败不影响业务
  }
}

/** 路由切换时记录一次页面访问（同一路径不重复） */
export function trackPageview(path: string) {
  if (!path || path === lastPageview) return
  lastPageview = path
  track('pageview')
}
