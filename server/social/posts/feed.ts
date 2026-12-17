import type { Filter } from 'mongodb'
import { fail } from '@server/errors'
import { listPeerIds } from '@server/network/repository'
import { getUserCard } from '@server/profile/cardRepository'
import { POST_TYPES, type ClientPost, type FeedMode, type PostDoc, type PostType } from '@/types/post'
import { hiddenUserIds } from '../blocks'
import { listFolloweeIds } from '../follows'
import { careerForCard } from '@server/career'
import { INDUSTRY_MODEL_VERSION, inferIndustry, isIndustryId } from '@/data/industryTaxonomy'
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
  let industryFilter = ''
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
    let industryId = opts.industryId && isIndustryId(opts.industryId) ? opts.industryId : card?.industryId || (card
      ? inferIndustry({
          role: card.role,
          bio: card.bio,
          scene: card.scene,
          tags: Object.values(card.tagGroups ?? {}).flat(),
        }).id
      : '')
    // 行业模型升级后，信息流也先触发一次重新判断，避免继续用旧行业过滤
    if (card && card.industrySource !== 'manual' && card.industryVersion !== INDUSTRY_MODEL_VERSION) {
      const refreshed = await careerForCard(card).catch(() => null)
      if (refreshed?.industryId) industryId = refreshed.industryId
    }
    if (industryId) {
      industryFilter = industryId
      // 本行业流既收内容属于该行业的博客，也收该行业作者发布的博客；
      // 否则作者写了一篇通用/跨行业文章时，自己的博客反而不会出现在本行业流。
      const industryAuthors = await cards
        .find({ industryId: industryFilter })
        .project<{ userId: string }>({ userId: 1 })
        .limit(2000)
        .toArray()
      industryAuthorIds = new Set(industryAuthors.map((row) => row.userId).filter(Boolean))
      const authorIds = [...industryAuthorIds]
      and.push({
        $or: [
          { industryIds: industryFilter },
          ...(authorIds.length ? [{ authorId: { $in: authorIds } }] : []),
        ],
      })
    }
    and.push({ visibility: 'public' })
  } else {
    and.push({ visibility: 'public' })
  }

  if (opts.cursor) {
    const [createdAt, id] = opts.cursor.split('|')
    if (createdAt && id) {
      and.push({ $or: [{ createdAt: { $lt: createdAt } }, { createdAt, id: { $lt: id } }] })
    }
  }

  if (opts.mode === 'industry' && !industryFilter) return { posts: [], nextCursor: null }
  const fetchLimit = industryFilter ? limit * 4 : limit
  const docs = await posts
    .find({ $and: and })
    .sort({ createdAt: -1, id: -1 })
    .limit(fetchLimit + 1)
    .toArray()
  const page = docs.slice(0, fetchLimit)
  const last = page[page.length - 1]
  let hydrated = await hydratePosts(page, viewerId)
  if (industryFilter) {
    hydrated = hydrated
      .filter((p) => p.industryIds?.includes(industryFilter) || industryAuthorIds.has(p.author.id))
      // 前端会按 industryIds 再做一次精确过滤；给作者匹配的博客补上当前行业
      .map((p) =>
        industryAuthorIds.has(p.author.id) && !p.industryIds?.includes(industryFilter)
          ? { ...p, industryIds: [...(p.industryIds ?? []), industryFilter] }
          : p,
      )
  }
  return {
    posts: opts.mode === 'author' ? hydrated : spreadAuthors(hydrated),
    nextCursor: docs.length > fetchLimit && last ? `${last.createdAt}|${last.id}` : null,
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
