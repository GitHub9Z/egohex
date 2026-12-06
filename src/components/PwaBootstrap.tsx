'use client'

import { useEffect } from 'react'
import { useAuth } from '@/context/AuthContext'
import {
  pushSupported,
  registerAppServiceWorker,
  subscribeToDmPush,
  syncDmPushSubscription,
} from '@/lib/push/client'

const AUTO_PUSH_KEY = 'egohex.push.autoRequested'

/** 注册 Service Worker；登录后同步或恢复推送订阅 */
export function PwaBootstrap() {
  const { user, loading } = useAuth()

  useEffect(() => {
    void registerAppServiceWorker()
  }, [])

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string }
      if (data?.type !== 'egohex-dm-open' || !data.url) return
      window.location.assign(new URL(data.url, window.location.origin).href)
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [])

  useEffect(() => {
    if (loading || !user || !pushSupported()) return

    void (async () => {
      await registerAppServiceWorker()

      if (Notification.permission === 'granted') {
        const synced = await syncDmPushSubscription()
        if (synced === 'synced') localStorage.setItem(AUTO_PUSH_KEY, '1')
        return
      }

      if (localStorage.getItem(AUTO_PUSH_KEY) === '1') {
        await subscribeToDmPush()
      }
    })()
  }, [user, loading])

  return null
}