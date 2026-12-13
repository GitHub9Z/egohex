'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { api } from '@/api/http'
import { extractSharedUrl, markSharedLinkConsumed, setPendingSharedLink, sharedPlatform, wasSharedLinkConsumed } from '@/lib/sharedLink'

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

        const [{ StatusBar, Style }, { SplashScreen }, { App: CapApp }, { Keyboard }] = await Promise.all([
          import('@capacitor/status-bar'),
          import('@capacitor/splash-screen'),
          import('@capacitor/app'),
          import('@capacitor/keyboard'),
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

        // iOS 原生键盘不会稳定触发 visualViewport 变化，直接把键盘高度同步给 WebView
        const applyKeyboard = (height: number) => {
          const root = document.documentElement
          const inset = Math.max(0, Math.round(height))
          const available = Math.max(320, Math.round(window.innerHeight - inset))
          root.setAttribute('data-native-keyboard', '')
          root.style.setProperty('--eh-keyboard-inset', `${inset}px`)
          root.style.setProperty('--eh-vv-height', `${available}px`)
          root.style.setProperty('--eh-vv-offset-top', '0px')
          root.toggleAttribute('data-keyboard-open', inset > 48)
        }
        const clearKeyboard = () => {
          const root = document.documentElement
          root.removeAttribute('data-native-keyboard')
          root.removeAttribute('data-keyboard-open')
          root.style.setProperty('--eh-keyboard-inset', '0px')
          root.style.setProperty('--eh-vv-height', `${Math.round(window.innerHeight)}px`)
          root.style.setProperty('--eh-vv-offset-top', '0px')
        }
        const show = await Keyboard.addListener('keyboardWillShow', (info) => applyKeyboard(info.keyboardHeight))
        const showDid = await Keyboard.addListener('keyboardDidShow', (info) => applyKeyboard(info.keyboardHeight))
        const hide = await Keyboard.addListener('keyboardWillHide', clearKeyboard)
        const hideDid = await Keyboard.addListener('keyboardDidHide', clearKeyboard)
        cleanups.push(
          () => void show.remove(),
          () => void showDid.remove(),
          () => void hide.remove(),
          () => void hideDid.remove(),
          clearKeyboard,
        )

        // 从第三方 App 复制分享链接后切回来，直接带链接打开发布框
        let readingClipboard = false
        const openSharedLink = (url: string) => {
          if (wasSharedLinkConsumed(url)) return
          markSharedLinkConsumed(url)
          setPendingSharedLink(url)
          if (window.location.pathname === '/feed') {
            window.dispatchEvent(new CustomEvent('egohex:shared-link', { detail: { url } }))
          } else {
            router.push(`/feed?compose=${encodeURIComponent(url)}`)
          }
        }
        const readSharedLink = async () => {
          if (readingClipboard || disposed || !user) return
          readingClipboard = true
          try {
            let text = ''
            try {
              const { Clipboard } = await import('@capacitor/clipboard')
              text = (await Clipboard.read()).value ?? ''
            } catch {
              // 旧版原生壳没有 Clipboard 插件时，退回 WebView 的剪贴板能力
              text = (await navigator.clipboard.readText()) ?? ''
            }
            const url = extractSharedUrl(text)
            if (url && sharedPlatform(url)) openSharedLink(url)
          } catch {
            /* 未授权剪贴板或原生插件不可用 */
          } finally {
            readingClipboard = false
          }
        }
        const stateHandle = await CapApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) window.setTimeout(() => void readSharedLink(), 250)
        })
        cleanups.push(() => void stateHandle.remove())
        window.setTimeout(() => void readSharedLink(), 600)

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
