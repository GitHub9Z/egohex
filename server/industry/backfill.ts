import { POST_INDUSTRY_MAX } from '@/data/industryTaxonomy'
import { randomUUID } from 'node:crypto'
import type { Db } from 'mongodb'
import type { PostDoc } from '@/types/post'
import { currentPost, revalidatePostEvidence, reviewPostEvidence } from './eventLinks'
import { rankPostIndustries } from './matching'

/** 只重算标签和已有事实的关联，不提取新事实、不发 Star、不合并历史记录。 */
export async function backfillIndustryMatches(db: Db, options: { after: string; limit: number }) {
  const posts = db.collection<PostDoc>('posts')
  const cursor = posts.find({
    id: { $gt: options.after }, $or: [{ kind: 'blog' }, { kind: { $exists: false } }], repostOf: { $exists: false },
  }).sort({ id: 1 }).limit(options.limit)
  const result = { scanned: 0, updated: 0, linked: 0, after: options.after }
  for await (const post of cursor) {
    const previous = JSON.stringify([post.industryIds, post.industryScores])
    if (!post.deletedAt && post.visibility === 'public' && post.body) {
      const hits = await rankPostIndustries({
        body: post.body, title: post.title, tags: post.tags?.map(tag => tag.tag),
      }, { purpose: 'post_industry_backfill', meta: { postId: post.id } })
      if (!hits) throw new Error('向量不可用，重试时传入 --after=' + result.after)
      post.industryScores = hits
      if (hits.length) post.industryIds = hits.map(row => row.id)
      else delete post.industryIds
    } else {
      post.industryScores = []
      delete post.industryIds
    }
    const reviews = await reviewPostEvidence(db, post)
    if (reviews.some(review => review?.match?.source === 'post')) {
      throw new Error('事件向量不可用，重试时传入 --after=' + result.after)
    }
    const allIds = new Set(post.industryIds)
    for (const row of reviews) for (const hit of row?.match?.industries ?? []) allIds.add(hit.id)
    if (allIds.size) post.industryIds = [...allIds].slice(0, POST_INDUSTRY_MAX)
    if (JSON.stringify([post.industryIds, post.industryScores]) !== previous) {
      const written = await posts.updateOne(currentPost(post), post.industryIds?.length
        ? { $set: { industryIds: post.industryIds, industryScores: post.industryScores } }
        : { $set: { industryScores: [] }, $unset: { industryIds: '' } })
      if (written.modifiedCount) result.updated++
    }
    if (await revalidatePostEvidence(db, post, reviews)) result.linked++
    result.scanned++
    result.after = post.id
  }
  return result
}

/** 只处理明确要求的批次。旧帖没有可信首发时间，补抽仅归档，不争夺 Star。 */
export async function queueMissingFacts(db: Db, options: { after: string; limit: number; apply: boolean }) {
  const posts = db.collection<PostDoc>('posts')
  const rows = posts.aggregate<PostDoc>([
    { $match: {
      id: { $gt: options.after }, visibility: 'public', deletedAt: { $exists: false },
      $or: [{ kind: 'blog' }, { kind: { $exists: false } }],
      repostOf: { $exists: false }, industryWork: { $exists: false }, body: { $type: 'string' },
    } },
    { $sort: { id: 1 } },
    { $match: { $expr: { $gte: [{ $strLenCP: '$body' }, 60] } } },
    { $lookup: { from: 'event_evidence', localField: 'id', foreignField: 'postId',
      pipeline: [{ $limit: 1 }, { $project: { _id: 1 } }], as: 'links' } },
    { $match: { 'links.0': { $exists: false } } },
    { $limit: options.limit },
  ])
  const result = { eligible: 0, queued: 0, after: options.after }
  for await (const post of rows) {
    result.eligible++
    result.after = post.id
    if (!options.apply) continue
    const job: NonNullable<PostDoc['industryWork']> = {
      id: randomUUID(), status: 'pending', historical: true, edited: false, classify: true, attempts: 0, next: new Date(),
    }
    const saved = await posts.updateOne({ ...currentPost(post), industryWork: { $exists: false } }, {
      $set: { industryWork: job },
    })
    result.queued += saved.modifiedCount
  }
  return result
}
