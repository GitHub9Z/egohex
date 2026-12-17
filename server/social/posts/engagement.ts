import { recordCareerEvent } from '@server/career'
import { inferIndustry } from '@/data/industryTaxonomy'
import type { PostDoc } from '@/types/post'

export function postIndustryId(doc: Pick<PostDoc, 'industryIds' | 'body' | 'tags'>): string {
  return doc.industryIds?.[0] ?? inferIndustry({ bio: doc.body.slice(0, 1500), tags: doc.tags.map((t) => t.tag) }).id
}

/** 阅读/点赞/评论/分享同一口径：只记录对他人行业内容的互动，不阻塞请求 */
export function recordEngagement(doc: PostDoc, userId: string, type: 'read' | 'like' | 'comment' | 'share'): void {
  if (!userId || userId === doc.authorId || postIndustryId(doc) === 'other') return
  void recordCareerEvent(userId, type, doc.id).catch(() => {})
}
