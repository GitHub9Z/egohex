import { createHash } from 'node:crypto'
import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { listPeerIds } from '@server/network/repository'
import type { ClientPost, PostDoc } from '@/types/post'
import { isBlockedEitherWay } from '../blocks'
import { type PostViewDoc, collections, isDup } from './store'
import { authorMap, hydratePosts } from './hydrate'
import { recordEarning, recordEngagement } from './engagement'

export async function loadVisiblePost(postId: string, viewerId: string | null): Promise<PostDoc> {
  const { posts } = await collections()
  const doc = await posts.findOne({ id: postId, deletedAt: { $exists: false } })
  if (!doc) fail(404, '内容不存在或已删除')
  if (viewerId && viewerId !== doc.authorId && (await isBlockedEitherWay(viewerId, doc.authorId))) {
    fail(404, '内容不存在或已删除')
  }
  if (doc.visibility === 'friends' && viewerId !== doc.authorId) {
    if (!viewerId || !(await listPeerIds(viewerId)).includes(doc.authorId)) {
      fail(403, '仅作者的直接好友可见')
    }
  }
  return doc
}

export async function getPost(postId: string, viewerId: string | null): Promise<ClientPost> {
  const doc = await loadVisiblePost(postId, viewerId)
  if (viewerId) recordEngagement(doc, viewerId, 'read')
  const [hydrated] = await hydratePosts([doc], viewerId)
  if (!hydrated) fail(404, '内容不存在或已删除')
  return hydrated
}

export async function countUserPosts(authorId: string, viewerId: string | null): Promise<number> {
  const { posts } = await collections()
  const canSeeFriends =
    viewerId === authorId || (viewerId ? (await listPeerIds(viewerId)).includes(authorId) : false)
  return posts.countDocuments({
    authorId,
    deletedAt: { $exists: false },
    ...(canSeeFriends ? {} : { visibility: 'public' as const }),
  })
}

export type PostReader = { id: string; name: string; image: string; role: string; readAt: string }

/** 记录一次阅读（同一用户/IP 只算一次），作者自己不计入 */
export async function recordPostView(postId: string, viewerId: string | null, ip: string): Promise<void> {
  const { posts } = await collections()
  const doc = await loadVisiblePost(postId, viewerId)
  if (viewerId && viewerId === doc.authorId) return
  const viewerKey = viewerId
    ? `u:${viewerId}`
    : `ip:${createHash('sha1').update(ip || 'unknown').digest('hex').slice(0, 16)}`
  const db = await getDb()
  try {
    await db
      .collection<PostViewDoc>('post_views')
      .insertOne({ postId, userId: viewerId, viewerKey, createdAt: new Date().toISOString() })
  } catch (e) {
    if (isDup(e)) return
    throw e
  }
  await posts.updateOne({ id: postId }, { $inc: { viewCount: 1 } })
  if (viewerId) recordEarning(doc, viewerId, 'read')
}

/** 作者查看谁读过：只返回登录用户，最多 200 条 */
export async function listPostReaders(postId: string, requesterId: string): Promise<PostReader[]> {
  const { posts } = await collections()
  const doc = await posts.findOne({ id: postId, deletedAt: { $exists: false } })
  if (!doc) fail(404, '博客不存在')
  if (doc.authorId !== requesterId) fail(403, '只有作者可以查看读者')
  const db = await getDb()
  const rows = await db
    .collection<PostViewDoc>('post_views')
    .find({ postId, userId: { $ne: null } })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray()
  const people = await authorMap([...new Set(rows.map((r) => r.userId!).filter(Boolean))])
  return rows
    .map((r) => {
      const a = r.userId ? people.get(r.userId) : null
      return a ? { ...a, readAt: r.createdAt } : null
    })
    .filter((x): x is PostReader => Boolean(x))
}
