import type { Db } from 'mongodb'
import type { IndustryEvent, EventEvidence } from '@/types/events'
import type { PostDoc } from '@/types/post'
import { POST_INDUSTRY_MAX, type RankedIndustry } from '@/data/industryTaxonomy'
import { matchEventIndustries, supportsQuote, timelineIndustries, type FactVector, type Match } from './matching'

export type EventDoc = Omit<IndustryEvent, 'topicInfluence'> & {
  starOwnerId?: string
  starOwnerName?: string
  starOwnerImage?: string
  dedupeKey?: string
  sourcePostId?: string // 旧数据使用的唯一索引，保留历史字段
  firstPostId?: string
  firstReportedAt?: string
  unclaimed?: boolean
  signature?: FactVector
  timelineHidden?: boolean
  matchRevision?: number
  updatedAt: string
  deletedAt?: string
}

export type EvidenceDoc = EventEvidence & {
  eventId: string
  inactive?: boolean
  inactiveAt?: string
  pauses?: { start: string; end: string }[]
  reportedAt?: string
  matches?: RankedIndustry[]
  matchSource?: Match['source']
  model?: string
  version?: string
}

export function matchFields(match: Match) {
  return {
    matches: match.industries, matchSource: match.source,
    ...(match.signature ? { model: match.signature.model, version: match.signature.version } : {}),
  }
}

/** 更新检索范围而不改变主行业、首发、账本或寿命。用版本比较避免两份并发证据互相覆盖。 */
export async function refreshEventLinks(db: Db, eventId: string) {
  const events = db.collection<EventDoc>('industry_events')
  for (let attempt = 0; attempt < 6; attempt++) {
    const event = await events.findOne({ id: eventId, deletedAt: { $exists: false } }, {
      projection: { industryId: 1, matchRevision: 1 },
    })
    if (!event) return
    const rows = await db.collection<EvidenceDoc>('event_evidence')
      .find({ eventId, inactive: { $ne: true } }, { projection: { matches: 1 } }).toArray()
    const industryIds = timelineIndustries(event.industryId, rows.map(row => row.matches ?? [{ id: event.industryId, similarity: 1 }]))
    const result = await events.updateOne(
      { id: eventId, matchRevision: event.matchRevision ?? { $exists: false } },
      {
        $set: { industryIds, evidenceCount: rows.length, timelineHidden: !rows.length || !industryIds.length },
        $inc: { matchRevision: 1 },
      },
    )
    if (result.matchedCount) return
  }
  throw new Error('Concurrent event update: ' + eventId)
}

export function currentPost(post: PostDoc) {
  return {
    id: post.id, authorId: post.authorId, body: post.body, visibility: post.visibility,
    ...(post.industryWork ? { 'industryWork.id': post.industryWork.id } : {}),
    ...(post.industryWork?.token ? { 'industryWork.token': post.industryWork.token } : {}),
    deletedAt: post.deletedAt ?? { $exists: false as const },
  }
}

/** 只有证据与文章仍是同一版本时才补充召回的行业，保持博客和时间轴可以相互检索。 */
export async function syncPostMatch(db: Db, post: PostDoc, match: Match | null) {
  const posts = db.collection<PostDoc>('posts')
  const filter = currentPost(post)
  if (!match?.industries.length) return Boolean(await posts.findOne(filter, { projection: { _id: 1 } }))
  const extra = match.industries.map(row => row.id)
  const result = await posts.updateOne(filter, [{ $set: {
    industryIds: { $slice: [{ $reduce: {
      input: extra, initialValue: { $ifNull: ['$industryIds', []] },
      in: { $cond: [{ $in: ['$$this', '$$value'] }, '$$value', { $concatArrays: ['$$value', ['$$this']] }] },
    } }, POST_INDUSTRY_MAX] },
    eventIndustryIds: { $setUnion: [{ $ifNull: ['$eventIndustryIds', []] }, extra] },
  } }])
  return Boolean(result.matchedCount)
}

/** 模型故障时也要立即撤掉编辑后已不存在的引句。 */
export async function withdrawMissingQuotes(db: Db, post: PostDoc) {
  const evidence = db.collection<EvidenceDoc>('event_evidence')
  const links = await evidence.find({ postId: post.id, inactive: { $ne: true } }).toArray()
  for (const link of links) {
    if (!post.deletedAt && post.visibility === 'public' && supportsQuote(post.body, link.quote)) continue
    if (!await syncPostMatch(db, post, null)) return
    await evidence.updateOne({ _id: link._id, quote: link.quote, inactive: { $ne: true } }, {
      $set: { inactive: true, inactiveAt: post.updatedAt || new Date().toISOString() },
    })
    await refreshEventLinks(db, link.eventId)
  }
}

export function resumeEvidence(link: EvidenceDoc, now: string) {
  return link.inactiveAt ? {
    $push: { pauses: { start: link.inactiveAt, end: now } },
    $unset: { inactiveAt: '' as const },
  } : {}
}

/** 先完成向量请求，让补算能在写入之前发现服务中断。 */
export async function reviewPostEvidence(db: Db, post: PostDoc) {
  const evidence = db.collection<EvidenceDoc>('event_evidence')
  const links = await evidence.find({ postId: post.id }).toArray()
  const events = db.collection<EventDoc>('industry_events')
  return Promise.all(links.map(async link => {
    const event = await events.findOne({ id: link.eventId, deletedAt: { $exists: false } })
    if (!event) return null
    const valid = !post.deletedAt && post.visibility === 'public' && supportsQuote(post.body, link.quote)
    const match = valid
      ? await matchEventIndustries(event, link.quote, post.industryIds ?? [], post.id)
      : null
    return { link, match, valid }
  }))
}

/** 编辑后只复核已有事实，不允许通过反复改写同一篇博客再领首发。保留旧证据用于历史结算。 */
export async function revalidatePostEvidence(
  db: Db, post: PostDoc, prepared?: Awaited<ReturnType<typeof reviewPostEvidence>>,
): Promise<boolean> {
  const reviews = prepared ?? await reviewPostEvidence(db, post)
  if (!reviews.length) return false
  const evidence = db.collection<EvidenceDoc>('event_evidence')
  const events = db.collection<EventDoc>('industry_events')
  for (const review of reviews) {
    if (!review) continue
    const { link, valid, match } = review
    if (match?.source === 'post') throw new Error('event_vectors_unavailable')
    if (!await syncPostMatch(db, post, match)) return true
    const fields = match?.source === 'vector' ? matchFields(match) : valid && !match ? { matches: [] } : {}
    const active = Boolean(match?.industries.length)
    await evidence.updateOne({ _id: link._id, inactiveAt: link.inactiveAt ?? { $exists: false } }, {
      $set: { inactive: !active, ...fields, ...(!active && !link.inactiveAt ? { inactiveAt: new Date().toISOString() } : {}) },
      ...(active ? resumeEvidence(link, new Date().toISOString()) : {}),
    })
    if (match?.signature) {
      await events.updateOne({ id: link.eventId }, { $set: { signature: match.signature } })
    }
    await refreshEventLinks(db, link.eventId)
  }
  const active = await evidence.find({ postId: post.id, inactive: { $ne: true } }).toArray()
  await db.collection<PostDoc>('posts').updateOne(currentPost(post), {
    $set: { eventIndustryIds: [...new Set(active.flatMap(row => row.matches?.map(hit => hit.id) ?? []))] },
  })
  return true
}
