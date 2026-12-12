import * as webpush from 'web-push'
import { getVapidPrivateKey, getVapidPublicKey, getVapidSubject, pushConfigured } from '@server/push/config'
import { listPushSubscriptionsForUser, removePushSubscription } from '@server/push/repository'
import { sendFcmToUser } from './fcm'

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

export type PushMessage = {
  title: string
  body: string
  url: string
  tag: string
}

async function sendWebPush(recipientUserId: string, msg: PushMessage): Promise<void> {
  if (!ensureVapid()) return
  const subs = await listPushSubscriptionsForUser(recipientUserId)
  if (!subs.length) return
  const body = JSON.stringify({ ...msg, body: msg.body.trim().slice(0, 120) })
  await Promise.all(
    subs.map(async (row) => {
      try {
        await webpush.sendNotification({ endpoint: row.endpoint, keys: row.keys }, body)
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode
        console.warn('[push] send failed', { recipientUserId, status, endpoint: row.endpoint.slice(0, 48) })
        if (status === 404 || status === 410) {
          await removePushSubscription(recipientUserId, row.endpoint)
        }
      }
    }),
  )
}

export async function sendPushToUser(recipientUserId: string, msg: PushMessage): Promise<void> {
  if (!recipientUserId) return
  await Promise.all([
    sendWebPush(recipientUserId, msg).catch((e) => console.warn('[push] web failed', e)),
    sendFcmToUser(recipientUserId, msg).catch((e) => console.warn('[push] fcm failed', e)),
  ])
}

export type DmPushPayload = {
  fromName: string
  body: string
  peerId: string
}

export async function notifyUserDmPush(recipientUserId: string, payload: DmPushPayload): Promise<void> {
  await sendPushToUser(recipientUserId, {
    title: `${payload.fromName} · 私信`,
    body: payload.body,
    url: `/?hub=messages&peer=${encodeURIComponent(payload.peerId)}`,
    tag: `dm-${payload.peerId}`,
  })
}
