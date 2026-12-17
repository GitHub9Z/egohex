import { recordCareerEvent, scheduleCareerRefresh } from '@server/career'
import { getDb } from '@server/db/mongo'
import { starOwnersOfPost } from '@server/industry/events'
import { recordInfluence, type InfluenceAction } from '@server/influence/ledger'
import { inferIndustry } from '@/data/industryTaxonomy'
import type { PostDoc } from '@/types/post'

export function postIndustryId(doc: Pick<PostDoc, 'industryIds' | 'body' | 'tags'>): string {
  return doc.industryIds?.[0] ?? inferIndustry({ bio: doc.body.slice(0, 1500), tags: doc.tags.map((t) => t.tag) }).id
}

/** 他人的互动记入作者的博客收益，再刷新作者和所在话题 Star Owner 的影响力；不阻塞请求 */
export function recordEarning(doc: Pick<PostDoc, 'id' | 'authorId' | 'kind'>, actorId: string, action: InfluenceAction): void {
  if (!actorId || actorId === doc.authorId || doc.kind === 'find_people') return
  void (async () => {
    if (!(await recordInfluence(await getDb(), doc, actorId, action))) return
    const owners = await starOwnersOfPost(doc.id)
    for (const id of new Set([doc.authorId, ...owners])) scheduleCareerRefresh(id)
  })().catch(() => {})
}

/**
 * 阅读/点赞/评论/分享同一口径：只记录对他人行业内容的互动，不阻塞请求。
 * 阅读收益以详情页的阅读记录为准，见 recordPostView。
 */
export function recordEngagement(doc: PostDoc, userId: string, type: 'read' | 'like' | 'comment' | 'share'): void {
  if (!userId || userId === doc.authorId) return
  if (type !== 'read') recordEarning(doc, userId, type)
  if (postIndustryId(doc) === 'other') return
  void recordCareerEvent(userId, type, doc.id).catch(() => {})
}
