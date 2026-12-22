import type { Db } from 'mongodb'
import type { EventDoc } from './eventLinks'
import { factKey, factSimilarity, MIN_EVIDENCE } from './matching'

// Read-only. Only aggregate counts leave the database process and this script.
// A post without a link may be an opinion piece. Never automatically grant
// first-report rewards or merge historical events based on this report.
export async function auditIndustryEvents(db: Db) {
  const counts = {
    publicBlogs: 0,
    withoutActiveEvent: 0,
    unqueued: 0,
    failed: 0,
    noEvent: 0,
    completeWithoutEvent: 0,
    shortWithoutEvent: 0,
    atLeastTenEvents: 0,
    activeEvents: 0,
    exactPairs: 0,
    similarPairs: 0,
  }
  const posts = db
    .collection('posts')
    .aggregate<{
      status?: string
      length: number
      links: number
    }>([{ $match: { visibility: 'public', deletedAt: { $exists: false }, repostOf: { $exists: false }, $or: [{ kind: 'blog' }, { kind: { $exists: false } }], body: { $type: 'string' } } }, { $project: { id: 1, status: '$industryWork.status', length: { $strLenCP: '$body' } } }, { $match: { length: { $gte: MIN_EVIDENCE } } }, { $lookup: { from: 'event_evidence', localField: 'id', foreignField: 'postId', as: 'evidence', pipeline: [{ $match: { inactive: { $ne: true } } }, { $lookup: { from: 'industry_events', localField: 'eventId', foreignField: 'id', as: 'event', pipeline: [{ $match: { deletedAt: { $exists: false }, timelineHidden: { $ne: true } } }, { $project: { _id: 1 } }] } }, { $match: { 'event.0': { $exists: true } } }, { $project: { _id: 1 } }] } }, { $project: { status: 1, length: 1, links: { $size: '$evidence' } } }])
  for await (const row of posts) {
    counts.publicBlogs++
    if (row.status === 'failed') counts.failed++
    if (row.links >= 10) counts.atLeastTenEvents++
    if (row.links) continue
    counts.withoutActiveEvent++
    if (!row.status) counts.unqueued++
    if (row.status === 'no_event') counts.noEvent++
    if (row.status === 'complete') counts.completeWithoutEvent++
    if (row.length < 60) counts.shortWithoutEvent++
  }

  const events = db
    .collection<EventDoc>('industry_events')
    .find(
      {
        deletedAt: { $exists: false },
        timelineHidden: { $ne: true },
        eventDate: { $type: 'string' },
        title: { $type: 'string' },
      },
      {
        projection: {
          eventDate: 1,
          timePrecision: 1,
          eventType: 1,
          title: 1,
          summary: 1,
          entities: 1,
          signature: 1,
        },
      },
    )
    .sort({ eventDate: 1 })
  let recent: { day: number; key: string; row: EventDoc }[] = []
  for await (const row of events) {
    const day = Date.parse(row.eventDate)
    if (!Number.isFinite(day)) continue
    counts.activeEvents++
    const key = factKey(row)
    recent = recent.filter((entry) => day - entry.day <= 3 * 86400000)
    for (const prev of recent) {
      if (prev.key === key) counts.exactPairs++
      else if (factSimilarity(prev.row, row, prev.row.signature, row.signature) > 0) counts.similarPairs++
    }
    recent.push({ day, key, row })
  }
  return counts
}
