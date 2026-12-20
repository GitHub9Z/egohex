import { deletePost } from '@server/social/posts/remove'
import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'

export const POST_COOLDOWN_MS = 60_000
const DUP_WINDOW_MS = 7 * 24 * 3600_000

export async function assertCanPublish(userId: string) {
  if (!mongoEnabled()) return
  const db = await getDb()
  const mute = await db.collection<{ userId: string; until: number }>('mutes').findOne({ userId })
  if (mute && mute.until > Date.now()) throw new Error('账号已被禁言，请稍后再试')
  const last = await db
    .collection('posts')
    .findOne({ authorId: userId, deletedAt: { $exists: false } }, { sort: { createdAt: -1 } })
  if (last && Date.now() - new Date(last.createdAt).getTime() < POST_COOLDOWN_MS) {
    throw new Error('发布太快了，请稍等一分钟')
  }
}

export async function assertNotDuplicate(userId: string, contentHash: string) {
  if (!mongoEnabled()) return
  const db = await getDb()
  const since = new Date(Date.now() - DUP_WINDOW_MS).toISOString()
  const dup = await db.collection('posts').findOne({
    authorId: userId,
    contentHash,
    deletedAt: { $exists: false },
    createdAt: { $gte: since },
  })
  if (dup) throw new Error('相似内容最近已经发过了')
}

export async function reportPost(postId: string, reporterId: string, reason: string) {
  if (!mongoEnabled()) throw new Error('当前环境不支持举报')
  const db = await getDb()
  await db.collection('reports').insertOne({
    id: randomUUID(),
    postId,
    reporterId,
    reason: reason.slice(0, 200),
    status: 'pending',
    createdAt: new Date().toISOString(),
  })
}

export async function listReports() {
  if (!mongoEnabled()) return []
  const db = await getDb()
  const rows = await db.collection('reports').find({}).sort({ createdAt: -1 }).limit(200).toArray()
  const postIds = [...new Set(rows.map((r) => String(r.postId)))]
  const posts = await db.collection('posts').find({ id: { $in: postIds } }).toArray()
  const postMap = new Map(posts.map((p) => [p.id, p]))
  return rows.map((r) => ({
    ...r,
    post: postMap.get(String(r.postId))
      ? { id: r.postId, body: String(postMap.get(String(r.postId))?.body ?? '').slice(0, 100), authorId: postMap.get(String(r.postId))?.authorId }
      : null,
  }))
}

export async function reviewReport(id: string, action: 'hide' | 'mute' | 'dismiss') {
  if (!mongoEnabled()) throw new Error('当前环境不支持举报')
  const db = await getDb()
  const report = await db.collection<{ id: string; postId: string }>('reports').findOne({ id })
  if (!report) throw new Error('举报不存在')
  if (action === 'dismiss') {
    await db.collection('reports').updateOne({ id }, { $set: { status: 'dismissed' } })
    return { ok: true }
  }
  const post = await db.collection<{ id: string; authorId: string }>('posts').findOne({ id: report.postId })
  if (!post) throw new Error('博客不存在')
  if (action === 'hide') {
    if (await db.collection('posts').findOne({ id: post.id, deletedAt: { $exists: false } })) {
      await deletePost(post.id, post.authorId)
    }
  } else {
    await db.collection('mutes').updateOne(
      { userId: post.authorId },
      { $set: { userId: post.authorId, until: Date.now() + 24 * 3600_000 } },
      { upsert: true },
    )
  }
  await db.collection('reports').updateOne({ id }, { $set: { status: action } })
  return { ok: true }
}
