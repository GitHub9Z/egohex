import { getUserCard, upsertUserCard, type UserCardDoc } from './cardRepository'

export async function enablePublicAccount(userId: string): Promise<UserCardDoc> {
  const existing = await getUserCard(userId)
  if (!existing) throw new Error('请先完善名片')
  const now = new Date().toISOString()
  return upsertUserCard({
    ...existing,
    isPublicAccount: true,
    discoverable: true,
    publicAccountEnabledAt: existing.publicAccountEnabledAt ?? now,
    updatedAt: now,
  })
}

export async function disablePublicAccount(userId: string): Promise<UserCardDoc> {
  const existing = await getUserCard(userId)
  if (!existing) throw new Error('名片不存在')
  return upsertUserCard({
    ...existing,
    isPublicAccount: false,
    updatedAt: new Date().toISOString(),
  })
}
