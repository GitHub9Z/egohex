import type { Filter } from 'mongodb'
import { fail } from '@server/errors'
import { listPeerIds } from '@server/network/repository'
import { getUserCard } from '@server/profile/cardRepository'
import { POST_TYPES, type ClientPost, type FeedMode, type PostDoc, type PostType } from '@/types/post'
import { hiddenUserIds } from '../blocks'
import { listFolloweeIds } from '../follows'
import { careerForCard } from '@server/career'
import { INDUSTRY_MODEL_VERSION, industrySubtreeIds, isIndustryId } from '@/data/industryTaxonomy'
import { industryPage } from './industryFeed'
import { discoverFilter } from './preferences'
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
  const { posts } = await collections()
  const limit = Math.min(Math.max(Math.floor(opts.limit ?? 20), 1), 50)
  const viewerId = opts.viewerId
  const friends = viewerId ? await listPeerIds(viewerId) : []
  const hidden = [...(await hiddenUserIds(viewerId))]

  const and: Filter<PostDoc>[] = [{ deletedAt: { $exists: false } }]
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
    if (!selected && card && card.industrySource !== 'manual' && (card.industryVersion !== INDUSTRY_MODEL_VERSION || card.industryReason === '语义判断不可用')) {
      const refreshed = await careerForCard(card).catch(() => null)
      if (refreshed?.industryId) industryId = refreshed.industryId
    }
    if (!isIndustryId(industryId)) return { posts: [], nextCursor: null }
    and.push({ visibility: 'public' })
    return industryPage({
      viewerId, scope: industrySubtreeIds(industryId), and, limit, cursor: opts.cursor,
      network: new Set([...friends, ...await listFolloweeIds(viewerId)]),
      filterKey: JSON.stringify([industryId, opts.type, Boolean(opts.serviceOpenOnly)]),
    })
  } else {
    and.push({ visibility: 'public' })
    const preferences = viewerId && await discoverFilter(viewerId)
    if (preferences) and.push(preferences)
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
