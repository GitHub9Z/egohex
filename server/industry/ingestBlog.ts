import { chatJsonCompletion } from '@server/llm/chatJson'
import {
  EVENT_EXTRACT_SYSTEM,
  industryCandidatesText,
  recordExtractedEvent,
  type ExtractedEvent,
} from '@server/industry/events'
import { classifyIndustries } from '@server/industry/classify'
import { getDb, mongoEnabled } from '@server/db/mongo'
import type { PostDoc } from '@/types/post'

/**
 * 发帖入稿：行业已在发布时用向量判定；这里只抽行业事件（一次 LLM）。
 * 若发布时未写入 industryIds，再补一次向量分类，仍不调行业 LLM。
 */
export async function ingestBlogIntelligence(post: PostDoc): Promise<void> {
  if (!mongoEnabled() || !post.body || post.body.length < 40) return

  let working = post
  if (!working.industryIds?.length) {
    const hits = await classifyIndustries({
      bio: post.body.slice(0, 1500),
      title: post.title || undefined,
      tags: post.tags?.map((t) => t.tag),
    }).catch(() => [])
    const industryIds = hits.map((h) => h.id).filter((id) => id !== 'other')
    if (!industryIds.length) return
    const db = await getDb()
    await db.collection('posts').updateOne(
      { id: post.id },
      { $set: { industryIds, updatedAt: new Date().toISOString() } },
    )
    working = { ...post, industryIds }
  }

  const parsed = await chatJsonCompletion<ExtractedEvent>(
    EVENT_EXTRACT_SYSTEM,
    `发布日期：${post.createdAt.slice(0, 10)}\n标题：${post.title ?? ''}\n正文：\n${post.body.slice(0, 4000)}\n\n候选行业：\n${industryCandidatesText()}`,
    {
      temperature: 0.1,
      maxTokens: 800,
      purpose: 'event_extract',
      meta: { postId: post.id, userId: post.authorId },
    },
  ).catch(() => null)
  if (!parsed) return

  await recordExtractedEvent(working, parsed)
}
