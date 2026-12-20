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
  sourcePostId?: string
  signature?: FactVector
  timelineHidden?: boolean
  matchRevision?: number
  updatedAt: string
  deletedAt?: string
}

export type EvidenceDoc = EventEvidence & {
  eventId: string
  inactive?: boolean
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
    const industryIds = timelineIndustries(event.industryId, rows.map(row => row.matches ?? []))
    const result = await events.updateOne(
      { id: eventId, matchRevision: event.matchRevision ?? { $exists: false } },
      {
        $set: { industryIds, evidenceCount: rows.length, timelineHidden: !rows.length },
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
    deletedAt: post.deletedAt ?? { $exists: false as const },
  }
}

/** 只有证据与文章仍是同一版本时才补充召回的行业，保持博客和时间轴可以相互检索。 */
export async function syncPostMatch(db: Db, post: PostDoc, match: Match | null) {
  const posts = db.collection<PostDoc>('posts')
  const ids = post.industryIds ?? []
  const merged = [...new Set([...ids, ...(match?.industries.map(row => row.id) ?? [])])].slice(0, POST_INDUSTRY_MAX)
  const filter = currentPost(post)
  if (merged.length <= ids.length) return Boolean(await posts.findOne(filter, { projection: { _id: 1 } }))
  const result = await posts.updateOne(
    { ...filter, industryIds: ids }, { $set: { industryIds: merged } },
  )
  return Boolean(result.matchedCount)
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
    const match = valid && post.industryIds?.length
      ? await matchEventIndustries(event, link.quote, post.industryIds, post.id, post.body.indexOf(link.quote) >= 1500)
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
    if (!await syncPostMatch(db, post, match)) return true
    const fields = match?.source === 'vector' ? matchFields(match) : valid && !match ? { matches: [] } : {}
    await evidence.updateOne({ _id: link._id }, { $set: { inactive: !match?.industries.length, ...fields } })
    if (match?.signature) {
      await events.updateOne({ id: link.eventId }, { $set: { signature: match.signature } })
    }
    await refreshEventLinks(db, link.eventId)
  }
  return true
}
