import { DAY } from '@server/rateLimit'
import type { ClientPost, PostDoc } from '@/types/post'
import { searchPostVectors } from '@server/search/postEmbeddings'
import { collections } from './store'
import { hydratePosts } from './hydrate'

/** 找人检索用：近 60 天仍在接单的公开服务博客，按标题/正文命中打分，每位作者取最高分一条 */
export async function searchOpenServicePosts(
  terms: string[],
  limit = 200,
): Promise<{ authorId: string; post: PostDoc; score: number }[]> {
  const words = [...new Set(terms.map((t) => t.trim().toLowerCase()).filter((t) => t.length >= 2))].slice(0, 12)
  if (!words.length) return []
  const { posts } = await collections()
  const since = new Date(Date.now() - 60 * DAY).toISOString()
  const docs = await posts
    .find({
      type: 'service_offer',
      visibility: 'public',
      'service.status': 'open',
      deletedAt: { $exists: false },
      createdAt: { $gte: since },
    })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()

  const best = new Map<string, { authorId: string; post: PostDoc; score: number }>()
  for (const d of docs) {
    const title = (d.title ?? '').toLowerCase()
    const body = d.body.toLowerCase()
    const tags = d.tags.map((t) => t.tag.toLowerCase())
    let score = 0
    for (const w of words) {
      if (title.includes(w)) score += 3
      if (tags.some((t) => t.includes(w) || w.includes(t))) score += 2
      if (body.includes(w)) score += 1
    }
    if (score < 2) continue
    const prev = best.get(d.authorId)
    if (!prev || prev.score < score) best.set(d.authorId, { authorId: d.authorId, post: d, score })
  }
  return [...best.values()].sort((a, b) => b.score - a.score)
}

/** 搜索页的帖子语义召回；没有向量配置时退化为关键词 */
export async function searchPostsForSearch(query: string, viewerId: string | null): Promise<ClientPost[]> {
  const q = query.trim().slice(0, 200)
  if (!q) return []
  const { posts } = await collections()
  const hits = await searchPostVectors(q)
  let docs: PostDoc[] = []
  if (hits.length) {
    const rows = (await posts.find({ id: { $in: hits.map((h) => h.postId) }, visibility: 'public', deletedAt: { $exists: false } }).toArray()) as PostDoc[]
    const byId = new Map(rows.map((r) => [r.id, r]))
    docs = hits.map((h) => byId.get(h.postId)).filter((x): x is PostDoc => Boolean(x))
  } else {
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    docs = await posts
      .find({
        deletedAt: { $exists: false },
        visibility: 'public',
        $or: [{ title: { $regex: safe, $options: 'i' } }, { body: { $regex: safe, $options: 'i' } }],
      })
      .sort({ createdAt: -1 })
      .limit(12)
      .toArray()
  }
  const hydrated = await hydratePosts(docs, viewerId)
  const order = new Map(docs.map((d, i) => [d.id, i]))
  return hydrated.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99))
}
