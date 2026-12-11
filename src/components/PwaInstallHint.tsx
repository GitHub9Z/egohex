'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '@/context/LocaleContext'
import {
  canShowChromiumInstallPrompt,
  isIosDevice,
  isIosInAppBrowser,
  isIosSafari,
  isNativeApp,
  isStandaloneDisplay,
} from '@/lib/pwa/platform'
import './PwaInstallHint.css'

const DISMISS_KEY = 'egohex.pwa.hint.dismissed'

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
    if (isStandaloneDisplay() || isNativeApp()) return
    if (localStorage.getItem(DISMISS_KEY) === '1') return

    if (isIosDevice()) {
      setMode(isIosInAppBrowser() ? 'ios-inapp' : isIosSafari() ? 'ios-safari' : 'ios-safari')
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
    localStorage.setItem(DISMISS_KEY, '1')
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