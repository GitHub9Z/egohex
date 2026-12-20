import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import type { PostDoc } from '@/types/post'
import { embeddingSpec } from '@server/search/embedding'
import { currentPost, revalidatePostEvidence, withdrawMissingQuotes } from './eventLinks'
import { extractAndRecordEvent } from './events'
import { rankPostIndustries } from './matching'

type Work = NonNullable<PostDoc['industryWork']>

/** 入库同一笔写入任务和正文，避免重启时只留下文章。 */
export function industryWork(edited: boolean, classify: boolean): Work {
  return { id: randomUUID(), edited, classify, attempts: 0, status: 'pending', next: new Date(), ...embeddingSpec() }
}

export async function ingestBlogIntelligence(post: PostDoc, edited = false) {
  if (!mongoEnabled() || (post.kind && post.kind !== 'blog') || post.repostOf) return 'withdrawn'
  const db = await getDb()
  const withdrawn = post.deletedAt || post.visibility !== 'public'
  // 先撤回已消失的来源，模型不可用也不能让私密文章继续出现在时间轴。
  if (withdrawn || (edited && !post.industryWork)) {
    if (await revalidatePostEvidence(db, post)) return withdrawn ? 'withdrawn' : 'complete'
    if (withdrawn) return 'withdrawn'
  }
  if (edited) await withdrawMissingQuotes(db, post)
  if (post.industryWork?.classify) {
    const hits = await rankPostIndustries({
      body: post.body, title: post.title, tags: post.tags?.map(t => t.tag),
    }, { purpose: 'post_industry_vector_retry', meta: { postId: post.id } })
    if (!hits) throw new Error('post_vectors_unavailable')
    post.industryIds = hits.map(h => h.id)
    const result = await db.collection<PostDoc>('posts').updateOne(currentPost(post), {
      $set: { industryIds: post.industryIds, industryScores: hits, 'industryWork.classify': false },
    })
    if (!result.matchedCount) return 'withdrawn'
  }
  const linked = Boolean(edited && post.industryWork && await revalidatePostEvidence(db, post))
  // 已有证据的文章允许录入新事实，不能通过反复改写领取新的首发。
  if (post.body?.length >= 60 && await extractAndRecordEvent(post, linked || Boolean(post.industryWork?.historical))) return 'complete'
  if (linked && await db.collection('event_evidence').findOne({ postId: post.id, inactive: { $ne: true } })) {
    return 'complete'
  }
  return 'no_event'
}

export async function runIndustryWork(id: string, jobId: string) {
  const posts = (await getDb()).collection<PostDoc>('posts')
  const token = randomUUID()
  const post = await posts.findOneAndUpdate({
    id, 'industryWork.id': jobId, 'industryWork.next': { $lte: new Date() },
  }, {
    $set: { 'industryWork.token': token, 'industryWork.status': 'running', 'industryWork.next': new Date(Date.now() + 300_000) },
    $inc: { 'industryWork.attempts': 1 },
  }, { returnDocument: 'after' })
  const work = post?.industryWork
  if (!post || !work) return
  const filter = { id, 'industryWork.token': token, 'industryWork.id': jobId }
  try {
    const status = await ingestBlogIntelligence(post, work.edited)
    const spec = embeddingSpec()
    await posts.updateOne(filter, {
      $set: { 'industryWork.status': status, ...(spec ? {
        'industryWork.model': spec.model, 'industryWork.version': spec.version,
      } : {}) },
      $unset: { 'industryWork.next': '', 'industryWork.token': '', 'industryWork.reason': '' },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    const reason = /^(post_vectors_unavailable|event_vectors_unavailable|event_extract_failed|llm_unconfigured)$/.test(message)
      ? message : 'industry_processing_failed'
    const retry = work.attempts < 8 && reason !== 'llm_unconfigured'
    const next = new Date(Date.now() + Math.min(3600, 30 * 2 ** (work.attempts - 1)) * 1000)
    await posts.updateOne(filter, {
      $set: { 'industryWork.status': retry ? 'retry' : 'failed', 'industryWork.reason': reason,
        ...(retry ? { 'industryWork.next': next } : {}) },
      $unset: { 'industryWork.token': '', ...(!retry ? { 'industryWork.next': '' as const } : {}) },
    })
    console.warn('[industry]', id, reason, work.attempts)
  }
}

const runtime = globalThis as { industryTimer?: NodeJS.Timeout; industryBusy?: boolean }
export function startIndustryWorker() {
  if (!mongoEnabled() || runtime.industryTimer || process.env.NEXT_PHASE === 'phase-production-build') return
  const tick = async () => {
    if (runtime.industryBusy) return
    runtime.industryBusy = true
    try {
      const jobs = await (await getDb()).collection<PostDoc>('posts')
        .find({ 'industryWork.next': { $lte: new Date() } }, { projection: { id: 1, 'industryWork.id': 1 } })
        .sort({ 'industryWork.next': 1 }).limit(12).toArray()
      for (const job of jobs) if (job.industryWork) await runIndustryWork(job.id, job.industryWork.id)
    } catch (error) { console.error('[industry] retry', error) }
    finally { runtime.industryBusy = false }
  }
  runtime.industryTimer = setInterval(() => void tick(), 30_000)
  runtime.industryTimer.unref()
}

export function scheduleIndustryWork(post: PostDoc) {
  if (!post.industryWork) return
  startIndustryWorker()
  return runIndustryWork(post.id, post.industryWork.id).catch(e => console.error('[industry] dispatch', e))
}
