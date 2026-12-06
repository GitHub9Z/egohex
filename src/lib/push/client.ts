import { loadStoredToken } from '@/lib/authStorage'

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i)
  return out
}

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window
}

/** 从主屏幕打开的 PWA（iOS 推送仅在此模式下可用） */
export function isPwaStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export async function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
  } catch {
    return null
  }
}

export async function fetchPushVapidPublicKey(): Promise<string | null> {
  const res = await fetch('/api/push/vapid-public-key', { cache: 'no-store' })
  if (!res.ok) return null
  const data = (await res.json()) as { enabled?: boolean; publicKey?: string | null }
  return data.enabled && data.publicKey ? data.publicKey : null
}

export async function getPushSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready
  return reg.pushManager.getSubscription()
}

async function persistSubscriptionOnServer(sub: PushSubscription): Promise<boolean> {
  const json = sub.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false

  const token = loadStoredToken()
  if (!token) return false

  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      subscription: {
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      },
    }),
  })

  return res.ok
}

async function ensureBrowserPushSubscription(publicKey: string): Promise<PushSubscription> {
  const reg = (await registerAppServiceWorker()) ?? (await navigator.serviceWorker.ready)
  const existing = await reg.pushManager.getSubscription()
  if (existing) return existing
  return reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
  })
}

/** 已有通知权限时，把本机 Push 订阅同步到服务端（登录后 / 每次打开 PWA） */
export async function syncDmPushSubscription(): Promise<
  'synced' | 'no-permission' | 'unconfigured' | 'unsupported' | 'unauthenticated'
> {
  if (!pushSupported()) return 'unsupported'
  if (!loadStoredToken()) return 'unauthenticated'

  const publicKey = await fetchPushVapidPublicKey()
  if (!publicKey) return 'unconfigured'
  if (Notification.permission !== 'granted') return 'no-permission'

  try {
    const sub = await ensureBrowserPushSubscription(publicKey)
    const ok = await persistSubscriptionOnServer(sub)
    return ok ? 'synced' : 'unsupported'
  } catch {
    return 'unsupported'
  }
}

export async function subscribeToDmPush(): Promise<'granted' | 'denied' | 'unsupported' | 'unconfigured'> {
  if (!pushSupported()) return 'unsupported'

  const publicKey = await fetchPushVapidPublicKey()
  if (!publicKey) return 'unconfigured'

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'denied'

  try {
    const sub = await ensureBrowserPushSubscription(publicKey)
    const ok = await persistSubscriptionOnServer(sub)
    return ok ? 'granted' : 'unsupported'
  } catch {
    return 'unsupported'
  }
}

export async function unsubscribeFromDmPush(): Promise<void> {
  if (!pushSupported()) return
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  if (!sub) return

  const token = loadStoredToken()
  await fetch('/api/push/unsubscribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  })
  await sub.unsubscribe()
}