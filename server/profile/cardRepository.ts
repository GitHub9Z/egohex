import type { UserTagGroups } from '@/data/presetTags'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type UserCardDoc = {
  userId: string
  displayName: string
  role: string
  bio: string
  tagGroups: UserTagGroups
  location: string
  scene: string
  image: string
  updatedAt: string
}

export async function getUserCard(userId: string): Promise<UserCardDoc | null> {
  if (!mongoEnabled()) return null
  const db = await getDb()
  return db.collection<UserCardDoc>('user_cards').findOne({ userId })
}

export async function upsertUserCard(card: UserCardDoc): Promise<UserCardDoc> {
  if (!mongoEnabled()) {
    throw new Error('MONGODB_URI 未配置，无法保存名片')
  }
  const db = await getDb()
  const payload = { ...card, updatedAt: new Date().toISOString() }
  await db.collection<UserCardDoc>('user_cards').updateOne(
    { userId: card.userId },
    { $set: payload },
    { upsert: true },
  )
  return payload
}