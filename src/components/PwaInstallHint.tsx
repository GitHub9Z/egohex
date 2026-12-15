'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '@/context/LocaleContext'
import {
  canShowChromiumInstallPrompt,
  isIosDevice,
  isInAppBrowser,
  isIosSafari,
  isNativeApp,
  isStandaloneDisplay,
} from '@/lib/pwa/platform'
import './PwaInstallHint.css'

const DISMISS_KEY = 'egohex.pwa.hint.dismissed'
const DISMISS_COOKIE = 'egohex_pwa_hint_dismissed'

function isPwaHintDismissed(): boolean {
  try {
    if (localStorage.getItem(DISMISS_KEY) === '1') return true
    if (sessionStorage.getItem(DISMISS_KEY) === '1') return true
  } catch {
    /* 隐私模式可能禁用存储 */
  }
  return document.cookie.split(';').some((part) => part.trim() === `${DISMISS_COOKIE}=1`)
}

function persistPwaHintDismissed(): void {
  try {
    localStorage.setItem(DISMISS_KEY, '1')
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.setItem(DISMISS_KEY, '1')
  } catch {
    /* ignore */
  }
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${DISMISS_COOKIE}=1; Max-Age=31536000; Path=/; SameSite=Lax${secure}`
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function PwaInstallHint() {
  const { m } = useLocale()
  const [visible, setVisible] = useState(false)
  const [mode, setMode] = useState<'ios-safari' | 'ios-inapp' | 'chromium' | null>(null)
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    // 根路径是品牌介绍页，不展示产品安装引导
    if (window.location.pathname === '/') return
    if (isStandaloneDisplay() || isNativeApp()) return
    if (isInAppBrowser()) return
    if (isPwaHintDismissed()) return

    if (isIosDevice()) {
      // 只有 Safari 才展示 iOS 安装步骤；Chrome/微信等内置浏览器直接不打扰
      if (!isIosSafari()) return
      setMode('ios-safari')
      setVisible(true)
      return
    }

    if (!canShowChromiumInstallPrompt()) return

    const onBip = (e: Event) => {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
      setMode('chromium')
      setVisible(true)
    }

    window.addEventListener('beforeinstallprompt', onBip)
    return () => window.removeEventListener('beforeinstallprompt', onBip)
  }, [])

  const dismiss = useCallback(() => {
    persistPwaHintDismissed()
    setVisible(false)
  }, [])

  const installChromium = useCallback(async () => {
    if (!deferred) return
    await deferred.prompt()
    await deferred.userChoice
    setDeferred(null)
    dismiss()
  }, [deferred, dismiss])

  if (!visible || !mode) return null

  const copy = m.pwa

  return (
    <aside className="pwa-hint" role="status" aria-live="polite">
      <div className="pwa-hint__row">
        <img className="pwa-hint__icon" src="/pwa/apple-touch-icon.png" alt="" width={40} height={40} />
        <div className="pwa-hint__body">
          <p className="pwa-hint__title">{copy.title}</p>
          {mode === 'ios-inapp' ? (
            <p className="pwa-hint__lead">{copy.iosInAppLead}</p>
          ) : mode === 'ios-safari' ? (
            <>
              <p className="pwa-hint__lead">{copy.iosSafariLead}</p>
              <ol className="pwa-hint__steps">
                <li>{copy.iosStepShare}</li>
                <li>{copy.iosStepAdd}</li>
              </ol>
            </>
          ) : (
            <p className="pwa-hint__lead">{copy.chromiumLead}</p>
          )}
          <div className="pwa-hint__actions">
            {mode === 'chromium' ? (
              <button type="button" className="pwa-hint__primary" onClick={() => void installChromium()}>
                {copy.install}
              </button>
            ) : null}
            <button type="button" className="pwa-hint__ghost" onClick={dismiss}>
              {copy.dismiss}
            </button>
          </div>
        </div>
        <button type="button" className="pwa-hint__close" onClick={dismiss} aria-label={copy.dismiss}>
          ×
        </button>
      </div>
    </aside>
  )
}