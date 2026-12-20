import { getDb, mongoEnabled } from '@server/db/mongo'
import type { PostDoc } from '@/types/post'

const MAX_MATCHES = 10
const BACKFILL_LIMIT = 3

/** 用找人检索同一套语义/意图能力，给找人帖找匹配用户 */
export async function matchFindPost(authorId: string, body: string): Promise<string[]> {
  if (!mongoEnabled() || !body.trim()) return []
  const { findPeople } = await import('@server/findPeople')
  const result = await findPeople(body, authorId)
  return [...new Set(result.matchedIds)]
    .filter((id) => id && id !== authorId)
    .slice(0, MAX_MATCHES)
}

/** 老找人帖没有匹配快照时懒补齐，最多一次补 3 条，避免拖慢信息流 */
export async function ensureFindPostMatches(docs: PostDoc[]): Promise<void> {
  if (!mongoEnabled()) return
  const targets = docs
    .filter((d) => d.kind === 'find_people' && d.visibility === 'public' && !d.findMatchesAt && !d.findMatchIds?.length)
    .slice(0, BACKFILL_LIMIT)
  if (!targets.length) return
  const { posts } = { posts: (await getDb()).collection<PostDoc>('posts') }
  await Promise.all(
    targets.map(async (post) => {
      try {
        const ids = await matchFindPost(post.authorId, post.body)
        const now = new Date().toISOString()
        post.findMatchIds = ids
        post.findMatchesAt = now
        await posts.updateOne(
          { id: post.id },
          { $set: { findMatchIds: ids, findMatchesAt: now } },
        )
      } catch {
        /* 单条失败下次读取再补 */
      }
    }),
  )
}
