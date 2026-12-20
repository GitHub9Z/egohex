import { randomUUID } from 'node:crypto'
import type { Db, Filter } from 'mongodb'
import { POST_INDUSTRY_MIN_SIM } from '@/data/industryTaxonomy'
import { getDb } from '@server/db/mongo'
import type { ClientPost, PostDoc } from '@/types/post'
import { hydratePosts } from './hydrate'

type Lane = { ids: string[]; after?: Pick<PostDoc, 'createdAt' | 'id'>; done?: boolean }
type Page = {
  _id: string; viewerId: string; filterKey: string; expiresAt: Date
  content: Lane; peers: Lane; recentAuthors: string[]
}
type Options = {
  viewerId: string; scope: string[]; and: Filter<PostDoc>[]; limit: number
  cursor?: string; filterKey: string; network: Set<string>
}

const topicIds = (post: PostDoc) => [...new Set([...(post.industryIds ?? []), ...(post.eventIndustryIds ?? [])])]

async function preferences(db: Db, viewerId: string, and: Filter<PostDoc>[]) {
  const recent = (name: string, filter: object) => db.collection<{ postId: string; createdAt: string }>(name)
    .find(filter, { projection: { postId: 1 } }).sort({ createdAt: -1 }).limit(80).toArray()
  const [reads, likes, replies] = await Promise.all([
    recent('post_views', { userId: viewerId }), recent('post_likes', { userId: viewerId }),
    recent('post_comments', { authorId: viewerId, deletedAt: { $exists: false } }),
  ])
  const seen = new Set(reads.map(row => row.postId))
  const weights = new Map<string, number>()
  for (const [rows, points] of [[reads, 1], [likes, 3], [replies, 4]] as const) {
    for (const id of new Set(rows.map(r => r.postId))) weights.set(id, (weights.get(id) ?? 0) + points)
  }
  const affinity = new Map<string, number>()
  if (weights.size) {
    const posts = await db.collection<PostDoc>('posts').find({ $and: [...and, { id: { $in: [...weights.keys()] } }] },
      { projection: { id: 1, industryIds: 1, eventIndustryIds: 1 } }).toArray()
    for (const post of posts) for (const id of topicIds(post)) {
      affinity.set(id, (affinity.get(id) ?? 0) + (weights.get(post.id) ?? 0))
    }
  }
  return { seen, affinity, scale: Math.max(8, ...affinity.values()) }
}

/** 两路独立取候选。游标记录扫描边界和待展示 ID，绝不用排序后的最后一条推算下一页。 */
export async function industryPage({ viewerId, scope, and, limit, cursor, filterKey, network }: Options) {
  const db = await getDb()
  const pages = db.collection<Page>('industry_feed_pages')
  const posts = db.collection<PostDoc>('posts')
  const page = cursor ? await pages.findOne({ _id: cursor, viewerId, filterKey, expiresAt: { $gt: new Date() } }) : {
    content: { ids: [] } as Lane, peers: { ids: [] } as Lane, recentAuthors: [] as string[],
  }
  if (!page) return { posts: [], nextCursor: null }
  const hits = [{ industryIds: { $in: scope } }, { eventIndustryIds: { $in: scope } }]
  const peerLimit = Math.ceil(limit / 5)
  const candidates = async (lane: Lane, peer: boolean) => {
    const filters = [...and, peer ? { $nor: hits } : { $or: hits }]
    const required = peer ? peerLimit : limit
    const size = Math.max(40, required * 3)
    const authorCheck = peer ? [
      { $lookup: { from: 'user_cards', localField: 'authorId', foreignField: 'userId',
        pipeline: [{ $match: { industryId: { $in: scope } } }, { $project: { _id: 1 } }, { $limit: 1 }], as: 'peer' } },
      { $match: { 'peer.0': { $exists: true } } }, { $unset: 'peer' },
    ] : []
    // 每次翻页均重验屏蔽、可见性、内容行业和当前名片。缓存不保存正文。
    const rows = lane.ids.length ? await posts.aggregate<PostDoc>([
      { $match: { $and: [...filters, { id: { $in: lane.ids } }] } }, ...authorCheck,
    ]).toArray() : []
    if (!lane.done && rows.length < required) {
      const edge = lane.after
      if (edge) filters.push({ $or: [{ createdAt: { $lt: edge.createdAt } }, { createdAt: edge.createdAt, id: { $lt: edge.id } }] })
      const next = await posts.aggregate<PostDoc>([
        { $match: { $and: filters } }, { $sort: { createdAt: -1, id: -1 } }, ...authorCheck, { $limit: size + 1 },
      ]).toArray()
      lane.done = next.length <= size
      const batch = next.slice(0, size)
      const last = batch.at(-1)
      if (last) lane.after = { createdAt: last.createdAt, id: last.id }
      rows.push(...batch)
    }
    return rows
  }
  const [content, prefs] = await Promise.all([
    candidates(page.content, false), preferences(db, viewerId, and),
  ])
  // 正文有后续页时不扫描无关文章，直到需要补位或判断是否已到尾页。
  const peers = content.length > limit || (!page.content.done && content.length >= limit)
    ? null : await candidates(page.peers, true)
  const now = Date.now()
  const rank = (doc: PostDoc) => {
    const relevance = Math.max(POST_INDUSTRY_MIN_SIM, ...(doc.industryScores ?? []).filter(h => scope.includes(h.id)).map(h => h.similarity))
    const interest = Math.max(0, ...topicIds(doc).map(id => prefs.affinity.get(id) ?? 0)) / prefs.scale
    const ageDays = Math.max(0, now - Date.parse(doc.createdAt)) / 86400000
    const quality = Math.min(1, Math.log1p((doc.likeCount ?? 0) + 2 * (doc.commentCount ?? 0)) / 5)
    const event = doc.eventIndustryIds?.some(id => scope.includes(id))
    const score = 40 * relevance + 20 * interest + 15 / (1 + ageDays / 3) + 10 * quality +
      (event ? 10 : 0) + (network.has(doc.authorId) ? 5 : 0) - (prefs.seen.has(doc.id) ? 25 : 0)
    return { doc, score }
  }
  const picked: PostDoc[] = []
  const recent = [...page.recentAuthors]
  const used = new Set<string>()
  const take = (rows: PostDoc[], count: number) => {
    const ranked = rows.map(rank).sort((a, b) => b.score - a.score ||
      b.doc.createdAt.localeCompare(a.doc.createdAt) || b.doc.id.localeCompare(a.doc.id))
    while (ranked.length && count > 0) {
      let best = -Infinity
      let index = 0
      for (const [i, { doc, score }] of ranked.entries()) {
        const repeats = recent.slice(-6).filter(id => id === doc.authorId).length
        const adjusted = score - 20 * repeats - (recent.at(-1) === doc.authorId ? 30 : 0)
          - (doc.automation && picked.at(-1)?.automation ? 12 : 0)
        if (adjusted > best) { best = adjusted; index = i }
      }
      const { doc } = ranked.splice(index, 1)[0]!
      if (used.has(doc.id)) continue
      used.add(doc.id)
      picked.push(doc)
      recent.push(doc.authorId)
      count--
    }
  }
  take(content, limit)
  if (peers) take(peers, Math.min(limit - picked.length, peerLimit))
  const pending = (rows: PostDoc[]) => rows.filter(row => !used.has(row.id)).map(row => row.id)
  page.content.ids = pending(content)
  if (peers) page.peers.ids = pending(peers)
  const more = [page.content, page.peers].some(lane => lane.ids.length || !lane.done)
  const nextCursor = more ? randomUUID() : null
  if (nextCursor) await pages.insertOne({
    _id: nextCursor, viewerId, filterKey, expiresAt: new Date(now + 3600_000),
    content: page.content, peers: page.peers, recentAuthors: recent.slice(-6),
  })
  const byId = new Map((await hydratePosts(picked, viewerId)).map(post => [post.id, post]))
  const result: ClientPost[] = []
  for (const doc of picked) {
    const post = byId.get(doc.id)
    if (post) result.push({ ...post, industryMatch: topicIds(doc).some(id => scope.includes(id)) ? 'content' : 'author' })
  }
  return { posts: result, nextCursor }
}
