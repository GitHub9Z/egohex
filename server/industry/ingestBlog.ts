import { getDb, mongoEnabled } from '@server/db/mongo'
import type { PostDoc } from '@/types/post'
import { currentPost, revalidatePostEvidence } from './eventLinks'
import { extractAndRecordEvent } from './events'
import { classifyPostIndustries } from './matching'

/** 发布和编辑共用整篇向量分类。只有公开博客可以进入行业时间轴。 */
export async function ingestBlogIntelligence(post: PostDoc, edited = false): Promise<void> {
  if (!mongoEnabled() || (post.kind && post.kind !== 'blog') || post.repostOf) return
  const db = await getDb()
  if (edited && await revalidatePostEvidence(db, post)) return
  if (post.deletedAt || post.visibility !== 'public' || !post.body || post.body.length < 60) return
  let working = post
  if (!post.industryIds?.length) {
    const industryIds = await classifyPostIndustries({
      body: post.body, title: post.title, tags: post.tags?.map(t => t.tag),
    }, { purpose: 'post_industry_vector_retry', meta: { postId: post.id } })
    if (!industryIds?.length) return
    const result = await db.collection<PostDoc>('posts').updateOne(
      currentPost(post), { $set: { industryIds } },
    )
    if (!result.matchedCount) return
    working = { ...post, industryIds }
  }
  await extractAndRecordEvent(working)
}
