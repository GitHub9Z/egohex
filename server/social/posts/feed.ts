import type { Filter } from 'mongodb'
import { fail } from '@server/errors'
import { listPeerIds } from '@server/network/repository'
import { getUserCard } from '@server/profile/cardRepository'
import { POST_TYPES, type ClientPost, type FeedMode, type PostDoc, type PostType } from '@/types/post'
import { hiddenUserIds } from '../blocks'
import { listFolloweeIds } from '../follows'
import { careerForCard } from '@server/career'
import { INDUSTRY_MODEL_VERSION, industrySubtreeIds, isIndustryId } from '@/data/industryTaxonomy'
import { collections } from './store'
import { hydratePosts } from './hydrate'

/** 关注流包含自己和好友，发现流仅公开，个人主页按好友关系过滤。 */
export async function listFeed(opts: {
  viewerId: string | null
  mode: FeedMode
  authorId?: string
  type?: PostType
  serviceOpenOnly?: boolean
  cursor?: string
  limit?: number
  industryId?: string
}): Promise<{ posts: ClientPost[]; nextCursor: string | null }> {
  const { posts, cards } = await collections()
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50)
  const viewerId = opts.viewerId
  const friends = viewerId ? await listPeerIds(viewerId) : []
  const hidden = [...(await hiddenUserIds(viewerId))]

  const and: Filter<PostDoc>[] = [{ deletedAt: { $exists: false } }]
  let industryScope = new Set<string>()
  let industryAuthorIds = new Set<string>()
  if (hidden.length) and.push({ authorId: { $nin: hidden } })
  // 小游戏降级为实验室入口，不再混入主信息流
  if (opts.mode !== 'author') and.push({ kind: { $ne: 'game' } })
  if (opts.type && POST_TYPES.includes(opts.type)) and.push({ type: opts.type })
  if (opts.serviceOpenOnly) and.push({ 'service.status': 'open' })

  if (opts.mode === 'author') {
    if (!opts.authorId) fail(400, '缺少作者')
    and.push({ authorId: opts.authorId })
    const canSeeFriends = viewerId === opts.authorId || friends.includes(opts.authorId)
    if (!canSeeFriends) and.push({ visibility: 'public' })
  } else if (opts.mode === 'following') {
    if (!viewerId) fail(401, '登录后查看关注的人')
    const followees = await listFolloweeIds(viewerId)
    const friendAuthors = [...new Set([...friends, viewerId])]
    and.push({
      $or: [
        { authorId: { $in: friendAuthors } },
        { authorId: { $in: followees }, visibility: 'public' },
      ],
    })
  } else if (opts.mode === 'industry') {
    if (!viewerId) fail(401, '登录后查看本行业内容')
    const card = await getUserCard(viewerId)
    const selected = isIndustryId(opts.industryId) ? opts.industryId : null
    let industryId = selected ?? card?.industryId
    // 行业模型升级后，信息流也先触发一次重新判断，避免继续用旧行业过滤
    if (!selected && card && card.industrySource !== 'manual' && card.industryVersion !== INDUSTRY_MODEL_VERSION) {
      const refreshed = await careerForCard(card).catch(() => null)
      if (refreshed?.industryId) industryId = refreshed.industryId
    }
    if (isIndustryId(industryId)) {
      const scope = industrySubtreeIds(industryId)
      industryScope = new Set(scope)
      // 本行业流既收内容属于该行业的博客，也收该行业作者发布的博客；
      // 否则作者写了一篇通用/跨行业文章时，自己的博客反而不会出现在本行业流。
      const industryAuthors = await cards
        .find({ industryId: { $in: scope } })
        .project<{ userId: string }>({ userId: 1 })
        .limit(2000)
        .toArray()
      industryAuthorIds = new Set(industryAuthors.map((row) => row.userId).filter(Boolean))
      const authorIds = [...industryAuthorIds]
      and.push({
        $or: [
          { industryIds: { $in: scope } },
          ...(authorIds.length ? [{ authorId: { $in: authorIds } }] : []),
        ],
      })
    }
    and.push({ visibility: 'public' })
  } else {
    and.push({ visibility: 'public' })
  }

  if (opts.mode === 'industry' && !industryScope.size) return { posts: [], nextCursor: null }

  // 行业流：多轮扫描直到滤满一页；游标跟「扫到的最后一条原始帖」走，避免漏掉已取出的匹配帖
  if (industryScope.size) {
    const collected: ClientPost[] = []
    let scanCursor = opts.cursor
    let lastExamined: { createdAt: string; id: string } | null = null
    let exhausted = false
    const batchSize = Math.min(limit * 3, 60)
    for (let round = 0; round < 6 && collected.length < limit && !exhausted; round++) {
      const filter: Filter<PostDoc>[] = [...and]
      if (scanCursor) {
        const [createdAt, id] = scanCursor.split('|')
        if (createdAt && id) {
          filter.push({ $or: [{ createdAt: { $lt: createdAt } }, { createdAt, id: { $lt: id } }] })
        }
      }
      const docs = await posts
        .find({ $and: filter })
        .sort({ createdAt: -1, id: -1 })
        .limit(batchSize + 1)
        .toArray()
      const page = docs.slice(0, batchSize)
      const hasMore = docs.length > batchSize
      if (!page.length) {
        exhausted = true
        break
      }

      const hydrated = await hydratePosts(page, viewerId)
      const byId = new Map(hydrated.map((p) => [p.id, p]))
      for (const doc of page) {
        lastExamined = { createdAt: doc.createdAt, id: doc.id }
        const p = byId.get(doc.id)
        if (!p) continue
        const authorHit = industryAuthorIds.has(p.author.id)
        const tagHit = p.industryIds?.some(id => industryScope.has(id))
        if (!tagHit && !authorHit) continue
        collected.push({ ...p, industryMatch: tagHit ? 'content' : 'author' })
        if (collected.length >= limit) break
      }
      if (collected.length >= limit) {
        exhausted = !hasMore && page[page.length - 1]?.id === lastExamined?.id
        break
      }
      if (!hasMore) {
        exhausted = true
        break
      }
      const last = page[page.length - 1]!
      scanCursor = `${last.createdAt}|${last.id}`
    }
    return {
      posts: spreadAuthors(collected.slice(0, limit)),
      nextCursor: exhausted || !lastExamined ? null : `${lastExamined.createdAt}|${lastExamined.id}`,
    }
  }

  if (opts.cursor) {
    const [createdAt, id] = opts.cursor.split('|')
    if (createdAt && id) {
      and.push({ $or: [{ createdAt: { $lt: createdAt } }, { createdAt, id: { $lt: id } }] })
    }
  }

  const docs = await posts
    .find({ $and: and })
    .sort({ createdAt: -1, id: -1 })
    .limit(limit + 1)
    .toArray()
  const page = docs.slice(0, limit)
  const last = page[page.length - 1]
  const hydrated = await hydratePosts(page, viewerId)
  return {
    posts: opts.mode === 'author' ? hydrated : spreadAuthors(hydrated),
    nextCursor: docs.length > limit && last ? `${last.createdAt}|${last.id}` : null,
  }
}

/** 同一作者最多连续 maxRun 篇，多出的顺延到后面，不丢弃（游标按原始页推进，丢了就再也拿不到）。 */
function spreadAuthors(list: ClientPost[], maxRun = 2): ClientPost[] {
  const out: ClientPost[] = []
  const pending: ClientPost[] = []
  const canPlace = (p: ClientPost) => {
    let run = 0
    for (let i = out.length - 1; i >= 0 && out[i]!.author.id === p.author.id; i--) run += 1
    return run < maxRun
  }
  for (const p of list) {
    for (let i = 0; i < pending.length; ) {
      if (canPlace(pending[i]!)) out.push(pending.splice(i, 1)[0]!)
      else i += 1
    }
    if (canPlace(p)) out.push(p)
    else pending.push(p)
  }
  return [...out, ...pending]
}
