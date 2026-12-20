import { getDb, mongoEnabled } from '@server/db/mongo'
import { industryNode } from '@/data/industryTaxonomy'
import type { EventEvidence, IndustryEvent, PostLinkedEvent } from '@/types/events'
import type { ClientPost } from '@/types/post'
import { supportsQuote } from './matching'

type EvidenceRow = EventEvidence & { eventId: string; inactive?: boolean }
type EventRow = Pick<
  IndustryEvent,
  'id' | 'title' | 'eventType' | 'eventDate' | 'timePrecision' | 'industryId' | 'industryIds' | 'industryName' | 'createdAt'
> & { deletedAt?: string; timelineHidden?: boolean }

/** 批量为帖子挂上关联事件摘要，避免列表/详情再打一次接口 */
export async function attachLinkedEvents(posts: ClientPost[]): Promise<void> {
  if (!mongoEnabled() || !posts.length) return
  const publicPosts = new Map(posts.filter(p => p.visibility === 'public').map(p => [p.id, p]))
  if (!publicPosts.size) return
  const postIds = [...publicPosts.keys()]
  const db = await getDb()
  const evidence = await db
    .collection<EvidenceRow>('event_evidence')
    .find({ postId: { $in: postIds }, inactive: { $ne: true } })
    .project<EvidenceRow>({ _id: 0, eventId: 1, postId: 1, role: 1, quote: 1 })
    .toArray()
  if (!evidence.length) return

  const eventIds = [...new Set(evidence.map((row) => row.eventId))]
  const events = await db
    .collection<EventRow>('industry_events')
    .find({ id: { $in: eventIds }, timelineHidden: { $ne: true }, deletedAt: { $exists: false } })
    .project<EventRow>({
      _id: 0,
      id: 1,
      title: 1,
      eventType: 1,
      eventDate: 1,
      timePrecision: 1,
      industryId: 1,
      industryIds: 1,
      industryName: 1,
      createdAt: 1,
    })
    .toArray()
  const byEvent = new Map(events.map((row) => [row.id, row]))

  const linkedByPost = new Map<string, PostLinkedEvent[]>()
  for (const row of evidence) {
    const event = byEvent.get(row.eventId)
    const source = publicPosts.get(row.postId)
    if (!event || !source || !supportsQuote(source.body, row.quote)) continue
    const item: PostLinkedEvent = {
      id: event.id,
      title: event.title,
      eventType: event.eventType,
      eventDate: event.eventDate,
      timePrecision: event.timePrecision,
      industryId: event.industryId,
      industryIds: event.industryIds ?? [event.industryId],
      industryName: event.industryName || industryNode(event.industryId)?.name,
      role: row.role,
    }
    const list = linkedByPost.get(row.postId) ?? []
    list.push(item)
    linkedByPost.set(row.postId, list)
  }

  for (const post of posts) {
    const list = linkedByPost.get(post.id)
    if (!list?.length) continue
    // Star 首帖优先，其余按事件发生日新到旧
    list.sort((a, b) => {
      if (a.role !== b.role) return a.role === 'first' ? -1 : 1
      return b.eventDate.localeCompare(a.eventDate) || a.title.localeCompare(b.title)
    })
    post.events = list
  }
}
