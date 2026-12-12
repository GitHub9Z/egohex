import { createSign } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import type { PushMessage } from './send'

type DeviceRow = { token: string; userId: string; platform: string }
type ServiceAccount = {
  project_id?: string
  client_email?: string
  private_key?: string
  token_uri?: string
}

let cachedToken: { token: string; expiresAt: number } | null = null

function serviceAccount(): ServiceAccount | null {
  const raw = process.env.FCM_SERVICE_ACCOUNT_JSON?.trim()
  if (!raw) return null
  try {
    const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')
    const data = JSON.parse(json) as ServiceAccount
    return data.project_id && data.client_email && data.private_key ? data : null
  } catch {
    return null
  }
}

function b64url(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url')
}

async function accessToken(account: ServiceAccount): Promise<string | null> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.token
  const now = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = b64url(
    JSON.stringify({
      iss: account.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: account.token_uri || 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  )
  try {
    const signer = createSign('RSA-SHA256')
    signer.update(`${header}.${claim}`)
    const assertion = `${header}.${claim}.${signer.sign(account.private_key!, 'base64url')}`
    const res = await fetch(account.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    })
    if (!res.ok) {
      console.warn('[fcm] oauth', res.status, (await res.text().catch(() => '')).slice(0, 160))
      return null
    }
    const data = (await res.json()) as { access_token?: string; expires_in?: number }
    if (!data.access_token) return null
    cachedToken = { token: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 }
    return data.access_token
  } catch (e) {
    console.warn('[fcm] oauth failed', e)
    return null
  }
}

/** FCM HTTP v1：只需要项目服务账号 JSON，不依赖 firebase-admin */
export async function sendFcmToUser(recipientUserId: string, msg: PushMessage): Promise<void> {
  if (!mongoEnabled()) return
  const account = serviceAccount()
  if (!account) return
  const db = await getDb()
  const rows = await db
    .collection<DeviceRow>('push_devices')
    .find({ userId: recipientUserId, platform: 'android' })
    .toArray()
  if (!rows.length) return
  const token = await accessToken(account)
  if (!token) return
  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id!)}/messages:send`
  await Promise.all(
    rows.map(async (row) => {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: {
              token: row.token,
              notification: { title: msg.title, body: msg.body.trim().slice(0, 120) },
              data: { link: msg.url, tag: msg.tag },
              android: { priority: 'high' },
            },
          }),
        })
        if (res.ok) return
        const text = await res.text().catch(() => '')
        if (res.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/i.test(text)) {
          await db.collection<DeviceRow>('push_devices').deleteOne({ token: row.token })
        } else {
          console.warn('[fcm] send failed', res.status, text.slice(0, 160))
        }
      } catch (e) {
        console.warn('[fcm] send error', e)
      }
    }),
  )
}
