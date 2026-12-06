import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type PushSubscriptionRow = {
  id: string
  userId: string
  endpoint: string
  keys: { p256dh: string; auth: string }
  userAgent?: string
  createdAt: string
  updatedAt: string
}

export type PushSubscriptionPayload = {
  endpoint: string
  keys: { p256dh: string; auth: string }
  expirationTime?: number | null
}

export async function savePushSubscription(
  userId: string,
  sub: PushSubscriptionPayload,
  userAgent?: string,
): Promise<void> {
  if (!mongoEnabled()) {
    throw new Error('MONGODB_URI is not configured')
  }
  const db = await getDb()
  const now = new Date().toISOString()
  await db.collection<PushSubscriptionRow>('push_subscriptions').updateOne(
    { userId, endpoint: sub.endpoint },
    {
      $set: {
        keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
        userAgent,
        updatedAt: now,
      },
      $setOnInsert: {
        id: randomUUID(),
        userId,
        endpoint: sub.endpoint,
        createdAt: now,
      },
    },
    { upsert: true },
  )
}

export async function removePushSubscription(userId: string, endpoint: string): Promise<void> {
  if (!mongoEnabled()) return
  const db = await getDb()
  await db.collection('push_subscriptions').deleteMany({ userId, endpoint })
}

export async function listPushSubscriptionsForUser(userId: string): Promise<PushSubscriptionRow[]> {
  if (!mongoEnabled()) return []
  const db = await getDb()
  return db.collection<PushSubscriptionRow>('push_subscriptions').find({ userId }).toArray()
}