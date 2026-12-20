import { fail } from '@server/errors'
import { scheduleCareerRefresh } from '@server/career'
import { deletePostEmbedding } from '@server/search/postEmbeddings'
import { industryWork, scheduleIndustryWork } from '@server/industry/ingestBlog'
import { collections } from './store'

export async function deletePost(postId: string, userId: string): Promise<void> {
  const { posts } = await collections()
  const doc = await posts.findOne({ id: postId, deletedAt: { $exists: false } })
  if (!doc) fail(404, '内容不存在或已删除')
  if (doc.authorId !== userId) fail(403, '只能删除自己的博客')
  const now = new Date().toISOString()
  const work = industryWork(true, false)
  const deleted = await posts.findOneAndUpdate(
    { id: postId, authorId: userId, deletedAt: { $exists: false } },
    { $set: {
      deletedAt: now, updatedAt: now, industryWork: work,
      ...(doc.tagClaim?.status === 'pending' ? { 'tagClaim.status': 'expired' as const } : {}),
    } }, { returnDocument: 'after' },
  )
  void deletePostEmbedding(postId).catch(() => {})
  if (deleted) await scheduleIndustryWork(deleted)
  scheduleCareerRefresh(userId)
}
