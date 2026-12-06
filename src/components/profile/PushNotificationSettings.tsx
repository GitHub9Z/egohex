'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '@/context/LocaleContext'
import {
  fetchPushVapidPublicKey,
  getPushSubscription,
  isPwaStandalone,
  pushSupported,
  registerAppServiceWorker,
  subscribeToDmPush,
  syncDmPushSubscription,
  unsubscribeFromDmPush,
} from '@/lib/push/client'
import './PushNotificationSettings.css'

const AUTO_PUSH_KEY = 'egohex.push.autoRequested'

export function PushNotificationSettings() {
  const { m } = useLocale()
  const [ready, setReady] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [serverConfigured, setServerConfigured] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const supported = pushSupported()
    if (!supported) {
      setReady(true)
      setServerConfigured(false)
      setEnabled(false)
      return
    }
    await registerAppServiceWorker()
    const publicKey = await fetchPushVapidPublicKey()
    setServerConfigured(Boolean(publicKey))
    const sub = await getPushSubscription().catch(() => null)
    if (sub && publicKey && Notification.permission === 'granted') {
      await syncDmPushSubscription()
    }
    setEnabled(Boolean(sub) && Notification.permission === 'granted')
    setReady(true)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const onEnable = async () => {
    setBusy(true)
    setNote(null)
    const result = await subscribeToDmPush()
    if (result === 'granted') {
      localStorage.setItem(AUTO_PUSH_KEY, '1')
      setEnabled(true)
      setNote(m.profile.push.enabled)
    } else if (result === 'denied') {
      setNote(m.profile.push.denied)
    } else if (result === 'unconfigured') {
      setNote(m.profile.push.unconfigured)
    } else {
      setNote(m.profile.push.unsupported)
    }
    setBusy(false)
  }

  const onDisable = async () => {
    setBusy(true)
    setNote(null)
    await unsubscribeFromDmPush()
    localStorage.removeItem(AUTO_PUSH_KEY)
    setEnabled(false)
    setNote(m.profile.push.disabled)
    setBusy(false)
  }

  if (!ready) return null

  return (
    <section className="push-settings" aria-labelledby="push-settings-title">
      <h3 id="push-settings-title" className="push-settings__title">
        {m.profile.push.title}
      </h3>
      <p className="push-settings__hint">{m.profile.push.hint}</p>
      {pushSupported() && !isPwaStandalone() ? (
        <p className="push-settings__muted">{m.profile.push.installHint}</p>
      ) : null}
      {!pushSupported() ? (
        <p className="push-settings__muted">{m.profile.push.unsupported}</p>
      ) : !serverConfigured ? (
        <p className="push-settings__muted">{m.profile.push.unconfigured}</p>
      ) : (
        <div className="push-settings__actions">
          {enabled ? (
            <button type="button" className="push-settings__ghost" disabled={busy} onClick={() => void onDisable()}>
              {m.profile.push.turnOff}
            </button>
          ) : (
            <button type="button" className="push-settings__primary" disabled={busy} onClick={() => void onEnable()}>
              {m.profile.push.turnOn}
            </button>
          )}
        </div>
      )}
      {note ? <p className="push-settings__note">{note}</p> : null}
    </section>
  )
}