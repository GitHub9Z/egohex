import type { Db } from 'mongodb'
import type { PostDoc } from '@/types/post'
import { currentPost, revalidatePostEvidence, reviewPostEvidence } from './eventLinks'
import { classifyPostIndustries } from './matching'

/** 只重算标签和已有事实的关联，不提取新事实、不发 Star、不合并历史记录。 */
export async function backfillIndustryMatches(db: Db, options: { after: string; limit: number }) {
  const posts = db.collection<PostDoc>('posts')
  const cursor = posts.find({
    id: { $gt: options.after }, $or: [{ kind: 'blog' }, { kind: { $exists: false } }], repostOf: { $exists: false },
  }).sort({ id: 1 }).limit(options.limit)
  const result = { scanned: 0, updated: 0, linked: 0, after: options.after }
  for await (const post of cursor) {
    const previous = post.industryIds ?? []
    if (!post.deletedAt && post.visibility === 'public' && post.body) {
      const ids = await classifyPostIndustries({
        body: post.body, title: post.title, tags: post.tags?.map(tag => tag.tag),
      }, { purpose: 'post_industry_backfill', meta: { postId: post.id } })
      if (!ids) throw new Error('向量不可用，重试时传入 --after=' + result.after)
      if (ids.length) post.industryIds = ids
      else delete post.industryIds
    }
    const reviews = await reviewPostEvidence(db, post)
    if (reviews.some(review => review?.match?.source === 'post')) {
      throw new Error('事件向量不可用，重试时传入 --after=' + result.after)
    }
    if ((post.industryIds ?? []).join('|') !== previous.join('|')) {
      const written = await posts.updateOne(currentPost(post), post.industryIds?.length
        ? { $set: { industryIds: post.industryIds } }
        : { $unset: { industryIds: '' } })
      if (written.modifiedCount) result.updated++
    }
    if (await revalidatePostEvidence(db, post, reviews)) result.linked++
    result.scanned++
    result.after = post.id
  }
  return result
}
