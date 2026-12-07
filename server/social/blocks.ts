import { getDb, mongoEnabled } from '@server/db/mongo'
import { disconnectUsers } from '@server/network/repository'

type BlockDoc = { blockerId: string; blockedId: string; createdAt: string }

async function col() {
  const db = await getDb()
  return db.collection<BlockDoc>('user_blocks')
}

/** 双向：我屏蔽的人 + 屏蔽了我的人。所有列表、检索、私信、信息流都要排除这些人 */
export async function hiddenUserIds(userId: string | null): Promise<Set<string>> {
  if (!userId || !mongoEnabled()) return new Set()
  const rows = await (await col())
    .find({ $or: [{ blockerId: userId }, { blockedId: userId }] })
    .project<BlockDoc>({ blockerId: 1, blockedId: 1 })
    .toArray()
  return new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)))
}

export async function blockState(
  viewerId: string,
  targetId: string,
): Promise<{ blockedByMe: boolean; blockedMe: boolean }> {
  if (!mongoEnabled() || viewerId === targetId) return { blockedByMe: false, blockedMe: false }
  const rows = await (await col())
    .find({
      $or: [
        { blockerId: viewerId, blockedId: targetId },
        { blockerId: targetId, blockedId: viewerId },
      ],
    })
    .toArray()
  return {
    blockedByMe: rows.some((r) => r.blockerId === viewerId),
    blockedMe: rows.some((r) => r.blockerId === targetId),
  }
}

export async function isBlockedEitherWay(a: string, b: string): Promise<boolean> {
  const s = await blockState(a, b)
  return s.blockedByMe || s.blockedMe
}

/** 屏蔽即断开：好友关系、关注、消息请求一并清掉 */
export async function blockUser(blockerId: string, blockedId: string): Promise<void> {
  const now = new Date().toISOString()
  await (await col()).updateOne(
    { blockerId, blockedId },
    { $setOnInsert: { blockerId, blockedId, createdAt: now } },
    { upsert: true },
  )
  const db = await getDb()
  await disconnectUsers(blockerId, blockedId)
  await db.collection('follows').deleteMany({
    $or: [
      { followerId: blockerId, followeeId: blockedId },
      { followerId: blockedId, followeeId: blockerId },
    ],
  })
  const [userLow, userHigh] = blockerId < blockedId ? [blockerId, blockedId] : [blockedId, blockerId]
  await db.collection('dm_requests').deleteOne({ userLow, userHigh })
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  await (await col()).deleteOne({ blockerId, blockedId })
}

export async function listBlockedIds(blockerId: string): Promise<string[]> {
  const rows = await (await col()).find({ blockerId }).sort({ createdAt: -1 }).toArray()
  return rows.map((r) => r.blockedId)
}
