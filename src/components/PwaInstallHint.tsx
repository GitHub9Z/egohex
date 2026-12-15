'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { dismissInstallHint, INSTALL_HINT_DISMISS_KEY, isInstallHintDismissed } from '@/lib/pwa/installHint'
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

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function PwaInstallHint() {
  const { m } = useLocale()
  const { authOpen, loading } = useAuth()
  const dialog = useRef<HTMLDialogElement>(null)
  const [prompt, setPrompt] = useState<'ios-safari' | BeforeInstallPromptEvent | null>(null)
  const [ready, setReady] = useState(false)
  const dismissed = useRef(false)
  const installing = useRef(false)
  const open = ready && !!prompt && !authOpen && !loading
  useBodyScrollLock(open, 'hint')

  const dismiss = useCallback(() => {
    if (dismissed.current) return
    dismissed.current = true
    dismissInstallHint()
    setPrompt(null)
  }, [])

  useEffect(() => {
    if (location.pathname === '/' || isStandaloneDisplay() || isNativeApp() || isInAppBrowser()) return
    if (isIosDevice()) {
      if (!isIosSafari() || isInstallHintDismissed()) return
      const frame = requestAnimationFrame(() => setPrompt('ios-safari'))
      return () => cancelAnimationFrame(frame)
    }
    if (!canShowChromiumInstallPrompt()) return

    const onPrompt = (event: Event) => {
      event.preventDefault()
      if (!dismissed.current && !isInstallHintDismissed()) setPrompt(event as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', dismiss)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', dismiss)
    }
  }, [dismiss])

  useEffect(() => {
    if (!prompt) return
    const syncDismissal = (event: StorageEvent) => {
      if (event.key !== INSTALL_HINT_DISMISS_KEY || !isInstallHintDismissed()) return
      dismissed.current = true
      setPrompt(null)
    }
    window.addEventListener('storage', syncDismissal)
    return () => window.removeEventListener('storage', syncDismissal)
  }, [prompt])

  // 登录恢复或分享跳转可能稍后才挂载业务弹窗。让出顶层，退出后再显示提示。
  useEffect(() => {
    if (!prompt || loading) return
    const root = document.documentElement
    const update = () => {
      setReady(!root.hasAttribute('data-modal-open') && !root.hasAttribute('data-keyboard-open'))
    }
    const observer = new MutationObserver(update)
    observer.observe(root, { attributes: true, attributeFilter: ['data-modal-open', 'data-keyboard-open'] })
    const frame = requestAnimationFrame(update)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [prompt, loading])

  useLayoutEffect(() => {
    if (!open || !dialog.current) return
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [open])

  async function installChromium() {
    if (!prompt || prompt === 'ios-safari' || installing.current || dismissed.current) return
    installing.current = true
    try {
      await prompt.prompt()
      await prompt.userChoice
    } catch {
      // 部分浏览器在用户关闭原生安装框时会拒绝 Promise。
    }
    dismiss()
  }

  if (!open) return null

  const copy = m.pwa

  return (
    <dialog
      ref={dialog}
      className="pwa-hint"
      aria-labelledby="pwa-hint-title"
      onCancel={(e) => { e.preventDefault(); dismiss() }}
      onClick={(e) => { if (e.target === e.currentTarget) dismiss() }}
    >
      <div className="pwa-hint__row">
        <img className="pwa-hint__icon" src="/pwa/apple-touch-icon.png" alt="" width={40} height={40} />
        <div className="pwa-hint__body">
          <p id="pwa-hint-title" className="pwa-hint__title">{copy.title}</p>
          {prompt === 'ios-safari' ? (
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
            {prompt !== 'ios-safari' ? (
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
    </dialog>
  )
}
