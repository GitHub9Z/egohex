import * as webpush from 'web-push'
import { getVapidPrivateKey, getVapidPublicKey, getVapidSubject, pushConfigured } from '@server/push/config'
import { listPushSubscriptionsForUser } from '@server/push/repository'

let vapidReady = false

function ensureVapid() {
  if (vapidReady) return pushConfigured()
  const publicKey = getVapidPublicKey()
  const privateKey = getVapidPrivateKey()
  if (!publicKey || !privateKey) return false
  webpush.setVapidDetails(getVapidSubject(), publicKey, privateKey)
  vapidReady = true
  return true
}

export type DmPushPayload = {
  fromName: string
  body: string
  peerId: string
}

export async function notifyUserDmPush(recipientUserId: string, payload: DmPushPayload): Promise<void> {
  if (!recipientUserId || !ensureVapid()) return

  const subs = await listPushSubscriptionsForUser(recipientUserId)
  if (!subs.length) return

  const preview = payload.body.trim().slice(0, 120)
  const title = `${payload.fromName} · 私信`
  const url = `/?hub=messages&peer=${encodeURIComponent(payload.peerId)}`

  const body = JSON.stringify({
    title,
    body: preview,
    url,
    tag: `dm-${payload.peerId}`,
  })

  await Promise.all(
    subs.map(async (row) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: row.endpoint,
            keys: row.keys,
          },
          body,
        )
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          const { removePushSubscription } = await import('@server/push/repository')
          await removePushSubscription(recipientUserId, row.endpoint)
        }
      }
    }),
  )
}