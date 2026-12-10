'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { api } from '@/api/http'

/** Hybrid 原生壳：只在 Capacitor 环境执行，Web/PWA 不加载任何原生插件 */
export function NativeBootstrap() {
  const router = useRouter()
  const { user } = useAuth()

  useEffect(() => {
    let disposed = false
    const cleanups: (() => void)[] = []

    void (async () => {
      try {
        const { Capacitor } = await import('@capacitor/core')
        if (!Capacitor.isNativePlatform()) return

        const [{ StatusBar, Style }, { SplashScreen }, { App: CapApp }] = await Promise.all([
          import('@capacitor/status-bar'),
          import('@capacitor/splash-screen'),
          import('@capacitor/app'),
        ])
        await StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
        await SplashScreen.hide().catch(() => {})

        const urlHandle = await CapApp.addListener('appUrlOpen', ({ url }) => {
          try {
            const parsed = new URL(url)
            if (!/egohex\.com$/i.test(parsed.hostname)) return
            router.push(parsed.pathname + parsed.search + parsed.hash)
          } catch {
            /* ignore malformed links */
          }
        })
        cleanups.push(() => void urlHandle.remove())

        if (!user) return
        const { PushNotifications } = await import('@capacitor/push-notifications')
        const permission = await PushNotifications.requestPermissions()
        if (permission.receive !== 'granted') return

        const registration = await PushNotifications.addListener('registration', (token) => {
          void api('/api/push/devices', {
            body: { token: token.value, platform: Capacitor.getPlatform() },
          }).catch(() => {})
        })
        const action = await PushNotifications.addListener('pushNotificationActionPerformed', (event) => {
          const link = event.notification.data?.link
          if (typeof link === 'string' && link.startsWith('/')) router.push(link)
        })
        cleanups.push(() => void registration.remove(), () => void action.remove())
        await PushNotifications.register()
      } catch {
        /* 原生能力失败不影响 Web 使用 */
      }
    })()

    return () => {
      disposed = true
      cleanups.forEach((fn) => fn())
      void disposed
    }
  }, [router, user])

  return null
}
