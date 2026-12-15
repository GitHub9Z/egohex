import type { Collection, ObjectId } from 'mongodb'

export type CommentLikeDoc = {
  _id: ObjectId | string
  commentId: string
  userId: string
  createdAt: string
}

// 新点赞利用 MongoDB 自带的 _id 唯一性。旧记录仍按评论和用户定位。
// 取消时只处理当前用户在该条评论上的记录，兼容历史重复点赞。
export async function toggleLike(likes: Collection<CommentLikeDoc>, commentId: string, userId: string) {
  const key = { commentId, userId }
  const _id = JSON.stringify([commentId, userId])
  for (let attempt = 0; ; attempt++) {
    const removed = await likes.deleteMany(key)
    if (removed.deletedCount > 0) return false
    try {
      await likes.insertOne({ _id, ...key, createdAt: new Date().toISOString() })
      return true
    } catch (error) {
      // 同一个人同时点击时，另一请求可能已先写入。重新按最新状态切换。
      if ((error as { code?: number }).code !== 11000 || attempt >= 2) throw error
    }
  }
}

export async function countLikes(likes: Collection<CommentLikeDoc>, commentId: string) {
  const row = await likes.aggregate<{ total: number }>([
    { $match: { commentId } },
    { $group: { _id: '$userId' } },
    { $count: 'total' },
  ]).next()
  return row?.total ?? 0
}
