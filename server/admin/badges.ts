import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { fail } from '@server/errors'
import { cleanUserBadges, type UserBadge, type UserBadgeInput } from '@/types/userBadge'

/** 覆盖写入用户身份标签；传空数组即清空 */
export async function setUserBadges(userId: string, raw: unknown): Promise<UserBadge[]> {
  if (!mongoEnabled()) fail(503, '未启用数据库')
  const id = String(userId || '').trim()
  if (!id) fail(400, '用户无效')

  const db = await getDb()
  const card = await db.collection('user_cards').findOne({ userId: id }, { projection: { userId: 1 } })
  if (!card) fail(404, '用户名片不存在')

  const input = Array.isArray(raw) ? (raw as UserBadgeInput[]) : []
  const badges = cleanUserBadges(
    input.map((row) => ({
      ...row,
      id: String(row.id ?? '').trim() || randomUUID(),
    })),
  )

  await db.collection('user_cards').updateOne(
    { userId: id },
    { $set: { badges, updatedAt: new Date().toISOString() } },
  )
  return badges
}
