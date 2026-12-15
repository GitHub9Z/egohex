import { randomUUID } from 'node:crypto'
import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { listPeerIds } from '@server/network/repository'
import { HOUR, MINUTE, rateLimit } from '@server/rateLimit'
import { syncTagMeta, verifiedTagLevel } from '@/lib/tagMeta'
import { tagMetaKey } from '@/types/tagMeta'
import { requiredEndorsementsFor, type ClientComment, type ClientPost } from '@/types/post'
import { hiddenUserIds, isBlockedEitherWay } from '../blocks'
import { notify } from '../notifications'
import { creditSponsorRevenue } from '@server/sponsors/store'
import { recordCareerEvent } from '@server/career'
import { inferIndustry } from '@/data/industryTaxonomy'
import { type CommentLikeDoc, type CommentDoc, collections, isDup } from './store'
import { claimExpired } from './rules'
import { authorMap } from './hydrate'
import { loadVisiblePost, getPost } from './read'

export async function likePost(postId: string, userId: string): Promise<number> {
  const doc = await loadVisiblePost(postId, userId)
  const { posts, likes } = await collections()
  try {
    await likes.insertOne({ postId, userId, createdAt: new Date().toISOString() })
  } catch (e) {
    if (isDup(e)) return 0
    throw e
  }
  await posts.updateOne({ id: postId }, { $inc: { likeCount: 1 } })
  const postIndustry = doc.industryIds?.[0] ?? inferIndustry({ bio: doc.body.slice(0, 1500), tags: doc.tags.map((t) => t.tag) }).id
  let influence = 0
  if (postIndustry !== 'other' && userId !== doc.authorId) {
    influence = await recordCareerEvent(userId, 'like', postId).catch(() => 0)
  }
  await creditSponsorRevenue(doc.authorId, postId, 'like', userId).catch(() => {})
  void notify({
    userId: doc.authorId,
    type: 'post_like',
    actorId: userId,
    text: (doc.title || doc.body).slice(0, 40),
    link: `/p/${postId}`,
  })
  return influence
}

export async function unlikePost(postId: string, userId: string): Promise<void> {
  const { posts, likes } = await collections()
  const res = await likes.deleteOne({ postId, userId })
  if (res.deletedCount) await posts.updateOne({ id: postId, likeCount: { $gt: 0 } }, { $inc: { likeCount: -1 } })
}

export async function addComment(
  postId: string,
  userId: string,
  bodyRaw: string,
  parentIdRaw?: string,
): Promise<ClientComment> {
  const doc = await loadVisiblePost(postId, userId)
  const body = bodyRaw.trim().slice(0, 500)
  if (!body) fail(400, '评论不能为空')
  if (!(await rateLimit(`comment:${userId}`, 60, HOUR))) fail(429, '评论太频繁了，稍后再试')

  const { posts, comments } = await collections()
  let parent: CommentDoc | null = null
  if (parentIdRaw) {
    parent = await comments.findOne({ id: parentIdRaw, postId, deletedAt: { $exists: false } })
    if (!parent) fail(404, '要回复的评论不存在')
  }
  // 只保留一层回复：回复「回复」时挂到同一条顶层评论下
  const row: CommentDoc = {
    id: randomUUID(),
    postId,
    authorId: userId,
    ...(parent ? { parentId: parent.parentId ?? parent.id } : {}),
    body,
    createdAt: new Date().toISOString(),
  }
  await comments.insertOne(row)
  await posts.updateOne({ id: postId }, { $inc: { commentCount: 1 } })
  if (doc.industryIds?.length && userId !== doc.authorId) void recordCareerEvent(userId, 'comment', postId).catch(() => {})

  void notify({ userId: doc.authorId, type: 'post_comment', actorId: userId, text: body.slice(0, 60), link: `/p/${postId}` })
  if (parent && parent.authorId !== doc.authorId) {
    void notify({ userId: parent.authorId, type: 'post_comment', actorId: userId, text: body.slice(0, 60), link: `/p/${postId}` })
  }
  const [hydrated] = await hydrateComments([row], userId, doc.authorId, parent ? [parent] : [])
  return hydrated!
}

async function hydrateComments(
  rows: CommentDoc[],
  viewerId: string | null,
  postAuthorId: string,
  extraParents: CommentDoc[] = [],
): Promise<ClientComment[]> {
  const parentsById = new Map([...rows, ...extraParents].map((r) => [r.id, r]))
  const authors = await authorMap([
    ...new Set([...rows, ...extraParents].map((r) => r.authorId)),
  ])
  const db = await getDb()
  const ids = rows.map((r) => r.id)
  const likeRows = ids.length
    ? await db.collection<CommentLikeDoc>('comment_likes').find({ commentId: { $in: ids } }).toArray()
    : []
  const likeCount = new Map<string, number>()
  const likedSet = new Set<string>()
  for (const l of likeRows) {
    likeCount.set(l.commentId, (likeCount.get(l.commentId) ?? 0) + 1)
    if (viewerId && l.userId === viewerId) likedSet.add(l.commentId)
  }
  return rows
    .map((r) => {
      const author = authors.get(r.authorId)
      if (!author) return null
      const parent = r.parentId ? parentsById.get(r.parentId) : undefined
      const parentAuthor = parent ? authors.get(parent.authorId) : undefined
      return {
        id: r.id,
        postId: r.postId,
        author,
        replyTo: parent && parentAuthor ? { id: parent.id, name: parentAuthor.name } : null,
        body: r.body,
        createdAt: r.createdAt,
        canDelete: Boolean(viewerId && (viewerId === r.authorId || viewerId === postAuthorId)),
        likeCount: likeCount.get(r.id) ?? 0,
        liked: likedSet.has(r.id),
      }
    })
    .filter((c): c is ClientComment => c !== null)
}

export async function listComments(postId: string, viewerId: string | null): Promise<ClientComment[]> {
  const doc = await loadVisiblePost(postId, viewerId)
  const { comments } = await collections()
  const hidden = [...(await hiddenUserIds(viewerId))]
  const rows = await comments
    .find({ postId, deletedAt: { $exists: false }, ...(hidden.length ? { authorId: { $nin: hidden } } : {}) })
    .sort({ createdAt: 1 })
    .limit(200)
    .toArray()
  return hydrateComments(rows, viewerId, doc.authorId)
}

export async function toggleCommentLike(
  postId: string,
  commentId: string,
  userId: string,
): Promise<{ liked: boolean; likeCount: number }> {
  await loadVisiblePost(postId, userId)
  if (!(await rateLimit(`comment-like:${userId}`, 60, MINUTE))) fail(429, '操作太频繁，稍后再试')
  const { comments } = await collections()
  const row = await comments.findOne({ id: commentId, postId, deletedAt: { $exists: false } })
  if (!row) fail(404, '评论不存在')
  const db = await getDb()
  const col = db.collection<CommentLikeDoc>('comment_likes')
  let liked = false
  try {
    await col.insertOne({ commentId, userId, createdAt: new Date().toISOString() })
    liked = true
  } catch (e) {
    if (!isDup(e)) throw e
    await col.deleteOne({ commentId, userId })
  }
  await comments.updateOne(
    { id: commentId },
    { $inc: { likeCount: liked ? 1 : -1 } },
  )
  const fresh = await comments.findOne({ id: commentId })
  return { liked, likeCount: Math.max(0, fresh?.likeCount ?? 0) }
}

export async function deleteComment(postId: string, commentId: string, userId: string): Promise<void> {
  const { posts, comments } = await collections()
  const [post, row] = await Promise.all([
    posts.findOne({ id: postId }),
    comments.findOne({ id: commentId, postId, deletedAt: { $exists: false } }),
  ])
  if (!post || !row) fail(404, '评论不存在')
  if (row.authorId !== userId && post.authorId !== userId) fail(403, '无权删除这条评论')
  await comments.updateOne({ id: commentId }, { $set: { deletedAt: new Date().toISOString() } })
  await posts.updateOne({ id: postId, commentCount: { $gt: 0 } }, { $inc: { commentCount: -1 } })
}

/** 背书：只有作者的直接好友可以；人数达标的那一次请求负责升级标签 */
export async function endorsePost(postId: string, userId: string): Promise<ClientPost> {
  const { posts, endorsements, cards } = await collections()
  const doc = await posts.findOne({ id: postId, type: 'tag_verify', deletedAt: { $exists: false } })
  if (!doc?.tagClaim) fail(404, '认证申请不存在')
  if (doc.authorId === userId) fail(400, '不能为自己背书')
  if (claimExpired(doc) || doc.tagClaim.status !== 'pending') fail(409, '这条认证申请已结束')
  if (await isBlockedEitherWay(userId, doc.authorId)) fail(403, '当前无法为对方背书')
  if (!(await listPeerIds(userId)).includes(doc.authorId)) fail(403, '只有对方的直接好友才能背书')

  try {
    await endorsements.insertOne({ postId, userId, createdAt: new Date().toISOString() })
  } catch (e) {
    if (isDup(e)) fail(409, '你已经背书过了')
    throw e
  }
  await posts.updateOne({ id: postId }, { $inc: { 'tagClaim.endorsementCount': 1 } })

  const required = requiredEndorsementsFor(doc.tagClaim.toLevel)
  // 用状态做条件：并发背书时只有一个请求能把 pending 翻成 approved
  const approved = await posts.findOneAndUpdate(
    { id: postId, 'tagClaim.status': 'pending', 'tagClaim.endorsementCount': { $gte: required } },
    { $set: { 'tagClaim.status': 'approved', updatedAt: new Date().toISOString() } },
    { returnDocument: 'after' },
  )

  const { category, tag, toLevel } = doc.tagClaim
  if (approved) {
    const card = await cards.findOne({ userId: doc.authorId })
    if (card?.tagGroups?.[category]?.includes(tag)) {
      const meta = syncTagMeta(card.tagGroups, card.tagMeta)
      const key = tagMetaKey(category, tag)
      if ((meta[key]?.level ?? 1) < toLevel) {
        meta[key] = verifiedTagLevel(toLevel, postId)
        await cards.updateOne(
          { userId: doc.authorId },
          { $set: { tagMeta: meta, updatedAt: new Date().toISOString() } },
        )
      }
    }
    void notify({ userId: doc.authorId, type: 'tag_upgraded', text: tag, link: `/p/${postId}` })
  } else {
    void notify({ userId: doc.authorId, type: 'endorse', actorId: userId, text: tag, link: `/p/${postId}` })
  }
  return getPost(postId, userId)
}
