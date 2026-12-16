import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { findUserById } from '@server/auth/store'
import { resolvePeople } from '@server/network/people'
import { DAY, rateLimit } from '@server/rateLimit'
import { toClientPerson } from '@server/sanitize/clientFacing'
import type { Person } from '@/types/person'
import { hiddenUserIds, isBlockedEitherWay } from './blocks'
import { notify } from './notifications'

type FollowDoc = { followerId: string; followeeId: string; createdAt: string }

async function col() {
  const db = await getDb()
  return db.collection<FollowDoc>('follows')
}

export async function followUser(followerId: string, followeeId: string, options?: { silent?: boolean }): Promise<void> {
  if (followerId === followeeId) fail(400, '不能关注自己')
  if (!(await findUserById(followeeId))) fail(404, '用户不存在')
  if (await isBlockedEitherWay(followerId, followeeId)) fail(403, '当前无法关注对方')
  if (!(await rateLimit(`follow:${followerId}`, 200, DAY))) fail(429, '今天关注的人太多了，明天再来')

  try {
    await (await col()).insertOne({ followerId, followeeId, createdAt: new Date().toISOString() })
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return
    throw e
  }
  if (options?.silent) return
  void notify({
    userId: followeeId,
    type: 'follow',
    actorId: followerId,
    link: `/u/${encodeURIComponent(followerId)}`,
  })
}

export async function unfollowUser(followerId: string, followeeId: string): Promise<void> {
  await (await col()).deleteOne({ followerId, followeeId })
}

export async function isFollowing(followerId: string, followeeId: string): Promise<boolean> {
  return Boolean(await (await col()).findOne({ followerId, followeeId }))
}

export async function followStats(userId: string): Promise<{ followers: number; following: number }> {
  const c = await col()
  const [followers, following] = await Promise.all([
    c.countDocuments({ followeeId: userId }),
    c.countDocuments({ followerId: userId }),
  ])
  return { followers, following }
}

export async function listFolloweeIds(userId: string, limit = 2000): Promise<string[]> {
  const rows = await (await col()).find({ followerId: userId }).limit(limit).toArray()
  return rows.map((r) => r.followeeId)
}

/** 关注/粉丝列表与计数：本人始终可见；他人受 hideFollowStats 控制 */
export async function canViewFollowStats(targetId: string, viewerId: string | null): Promise<boolean> {
  if (viewerId === targetId) return true
  const db = await getDb()
  const card = await db.collection<{ hideFollowStats?: boolean }>('user_cards').findOne(
    { userId: targetId },
    { projection: { hideFollowStats: 1 } },
  )
  return !card?.hideFollowStats
}

export async function listFollowPeople(
  userId: string,
  kind: 'followers' | 'following',
  viewerId: string | null,
): Promise<Person[]> {
  if (!(await canViewFollowStats(userId, viewerId))) fail(403, '对方已隐藏关注与粉丝')
  const filter = kind === 'followers' ? { followeeId: userId } : { followerId: userId }
  const rows = await (await col()).find(filter).sort({ createdAt: -1 }).limit(200).toArray()
  const ids = rows.map((r) => (kind === 'followers' ? r.followerId : r.followeeId))
  const hidden = await hiddenUserIds(viewerId)
  const visible = ids.filter((id) => !hidden.has(id))
  const map = await resolvePeople(visible)
  return visible.map((id) => map.get(id)).filter((p): p is Person => Boolean(p)).map(toClientPerson)
}
