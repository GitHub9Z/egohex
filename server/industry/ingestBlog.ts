import { getDb, mongoEnabled } from '@server/db/mongo'
import { chatJsonCompletion } from '@server/llm/chatJson'
import { INDUSTRIES, industryPath, isIndustryId } from '@/data/industryTaxonomy'
import type { PostDoc } from '@/types/post'
import {
  EVENT_EXTRACT_SYSTEM,
  industryCandidatesText,
  recordExtractedEvent,
  type ExtractedEvent,
} from '@server/industry/events'

type IngestPayload = ExtractedEvent & {
  postIndustryId?: string
  postIndustryConfidence?: number
  postIndustryReason?: string
}

const INGEST_SYSTEM = `${EVENT_EXTRACT_SYSTEM}

另外，请同时判断【整篇博客】最贴近的行业（作者在聊什么领域），写入：
"postIndustryId":"候选列表里的行业 id",
"postIndustryConfidence":0到1,
"postIndustryReason":"一句中文理由"
postIndustryId 看整篇内容的主业；industryId（事件字段）只看该事件本身，两者可以不同。
若 isEvent=false，事件相关字段可留空，但仍需给出 postIndustryId。`

function candidateText(): string {
  return INDUSTRIES.map((node) => `${node.id} | ${industryPath(node.id).join(' / ')} | ${node.keywords.join('、')}`).join('\n')
}

/**
 * 发帖入稿：一次大模型同时完成「帖子行业」+「事件抽取」，再写入时间轴。
 */
export async function ingestBlogIntelligence(post: PostDoc): Promise<void> {
  if (!mongoEnabled() || !post.body || post.body.length < 40) return

  const parsed = await chatJsonCompletion<IngestPayload>(
    INGEST_SYSTEM,
    `发布日期：${post.createdAt.slice(0, 10)}\n标题：${post.title ?? ''}\n正文：\n${post.body.slice(0, 4000)}\n\n候选行业：\n${candidateText()}\n\n（事件行业候选同下）\n${industryCandidatesText()}`,
    {
      temperature: 0.1,
      maxTokens: 1100,
      purpose: 'post_ingest',
      meta: { postId: post.id, userId: post.authorId },
    },
  )
  if (!parsed) return

  const postIndustryId = isIndustryId(parsed.postIndustryId) ? parsed.postIndustryId! : null
  let working = post
  if (postIndustryId && postIndustryId !== 'other') {
    const db = await getDb()
    await db.collection('posts').updateOne(
      { id: post.id },
      { $set: { industryIds: [postIndustryId], updatedAt: new Date().toISOString() } },
    )
    working = { ...post, industryIds: [postIndustryId] }
  } else if (!post.industryIds?.length) {
    return
  }

  await recordExtractedEvent(working, parsed)
}
