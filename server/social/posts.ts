import { createHash, randomUUID } from 'node:crypto'
import type { Filter } from 'mongodb'
import { getDb } from '@server/db/mongo'
import { fail } from '@server/http'
import { listPeerIds } from '@server/network/repository'
import { resolvePeople } from '@server/network/people'
import { getUserCard, getUserCardsByIds, type UserCardDoc } from '@server/profile/cardRepository'
import { DAY, HOUR, MINUTE, rateLimit } from '@server/rateLimit'
import { filterOwnedUploadUrls } from '@server/uploads/store'
import { TAG_CATEGORIES, cleanCustomTag, type TagCategory } from '@/data/presetTags'
import { syncTagMeta, tagValueGain, verifiedTagLevel } from '@/lib/tagMeta'
import { TAG_LEVEL_MAX, tagMetaKey, type TagItemLevel } from '@/types/tagMeta'
import {
  CLAIM_TTL_DAYS,
  GAME_TYPES,
  POST_TYPES,
  requiredEndorsementsFor,
  type ClientComment,
  type ClientPost,
  type CreatePostInput,
  type FeedMode,
  type GameDoc,
  type GameType,
  type PostAuthor,
  type PostDoc,
  type PostTagRef,
  type PostType,
  type ServiceInfo,
  type VideoInfo,
} from '@/types/post'
import { hiddenUserIds, isBlockedEitherWay } from './blocks'
import { listFolloweeIds } from './follows'
import { notify } from './notifications'
import { attachLinkImages, buildLinkCards } from '@server/news/linkImage'
import { buildAdjacency, loadAllConnections } from '@server/network/connectionGraph'
import { creditSponsorRevenue, sponsorMapForUsers } from '@server/sponsors/store'
import { assertCanPublish, assertNotDuplicate } from '@server/moderation/store'
import { generateGame } from '@server/games/generate'
import { createGameContest } from '@server/games/contest'
import { deletePostEmbedding, schedulePostEmbedding, searchPostVectors } from '@server/search/postEmbeddings'
import { ensureFindPostMatches, matchFindPost } from '@server/search/findPostMatches'
import { careerForCard, recordCareerEvent } from '@server/career'
import { careerValuesForPosts } from '@server/career/postValue'
import { INDUSTRY_MODEL_VERSION, inferIndustry, industryNode } from '@/data/industryTaxonomy'
import { classifyIndustry } from '@server/industry/classify'

type LikeDoc = { postId: string; userId: string; createdAt: string }
type EndorseDoc = { postId: string; userId: string; createdAt: string }
type PostViewDoc = { postId: string; userId: string | null; viewerKey: string; createdAt: string }
type CommentLikeDoc = { commentId: string; userId: string; createdAt: string }
type CommentDoc = {
  id: string
  postId: string
  authorId: string
  parentId?: string
  body: string
  createdAt: string
  deletedAt?: string
  likeCount?: number
}

async function collections() {
  const db = await getDb()
  return {
    posts: db.collection<PostDoc>('posts'),
    likes: db.collection<LikeDoc>('post_likes'),
    endorsements: db.collection<EndorseDoc>('post_endorsements'),
    comments: db.collection<CommentDoc>('post_comments'),
    cards: db.collection<UserCardDoc>('user_cards'),
  }
}

const CLAIM_TTL_MS = CLAIM_TTL_DAYS * DAY
const isDup = (e: unknown) => (e as { code?: number }).code === 11000

function claimExpired(post: Pick<PostDoc, 'tagClaim' | 'createdAt'>): boolean {
  return (
    post.tagClaim?.status === 'pending' && Date.parse(post.createdAt) + CLAIM_TTL_MS < Date.now()
  )
}

function cleanTagRefs(raw: unknown): PostTagRef[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: PostTagRef[] = []
  for (const r of raw) {
    const x = (r ?? {}) as Record<string, unknown>
    const category = (TAG_CATEGORIES as string[]).includes(String(x.category))
      ? (x.category as TagCategory)
      : 'skill'
    const tag = cleanCustomTag(String(x.tag ?? ''))
    if (!tag || seen.has(`${category}:${tag}`)) continue
    seen.add(`${category}:${tag}`)
    out.push({ category, tag })
    if (out.length >= 5) break
  }
  return out
}

function int(v: unknown): number | undefined {
  const n = Number(v)
  if (!Number.isFinite(n) || n < 0) return undefined
  return Math.min(10_000_000, Math.round(n))
}

function cleanService(type: PostType, raw: Partial<ServiceInfo> | undefined): ServiceInfo {
  const s = raw ?? {}
  const mode = s.mode === 'online' || s.mode === 'offline' || s.mode === 'both' ? s.mode : null
  if (!mode) fail(400, '请选择线上、线下或均可')
  const priceMin = int(s.priceMin)
  const priceMax = int(s.priceMax)
  if (priceMin != null && priceMax != null && priceMin > priceMax) fail(400, '最低价不能高于最高价')
  let deadline: string | undefined
  if (type === 'service_request' && s.deadline) {
    const d = String(s.deadline).slice(0, 10)
    const ts = Date.parse(`${d}T23:59:59`)
    if (!Number.isFinite(ts)) fail(400, '截止日期格式不正确')
    if (ts < Date.now()) fail(400, '截止日期不能早于今天')
    deadline = d
  }
  return {
    ...(priceMin != null ? { priceMin } : {}),
    ...(priceMax != null ? { priceMax } : {}),
    ...(s.unit ? { unit: String(s.unit).trim().slice(0, 12) } : {}),
    mode,
    ...(s.city ? { city: String(s.city).trim().slice(0, 24) } : {}),
    ...(deadline ? { deadline } : {}),
    status: 'open',
  }
}

function cleanLinkCards(cards: NonNullable<PostDoc['linkCards']>): NonNullable<PostDoc['linkCards']> {
  const out: NonNullable<PostDoc['linkCards']> = []
  const seen = new Set<string>()
  for (const c of cards) {
    const url = String(c.url ?? '').trim()
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue
    seen.add(url)
    out.push({
      url,
      title: String(c.title ?? '').trim().slice(0, 120) || url,
      site: String(c.site ?? '').trim().slice(0, 40),
      ...(c.description ? { description: String(c.description).trim().slice(0, 160) } : {}),
      ...(c.image && /^https?:\/\//i.test(c.image) ? { image: String(c.image).slice(0, 512) } : {}),
    })
    if (out.length >= 6) break
  }
  return out
}

export async function createPost(
  authorId: string,
  input: Partial<CreatePostInput>,
  opts: { automation?: PostDoc['automation']; linkCards?: PostDoc['linkCards']; allowExternalImages?: boolean } = {},
): Promise<ClientPost> {
  if (!(await rateLimit(`post:${authorId}`, 30, DAY))) fail(429, '今天发得太多了，明天再来')
  await assertCanPublish(authorId).catch((e) => fail(429, e instanceof Error ? e.message : '发布太快了'))
  const kind = input.kind === 'game' ? 'game' : input.kind === 'find_people' ? 'find_people' : 'blog'
  const type = kind === 'game' || kind === 'find_people' ? 'note' : POST_TYPES.includes(input.type as PostType) ? (input.type as PostType) : null
  if (!type) fail(400, '未知的博客类型')

  const card = await getUserCard(authorId)
  if (!card) fail(400, '请先完善名片再发布')

  const { posts, cards } = await collections()
  let game = null
  if (kind === 'game') {
    const gameType = input.game?.type
    if (!GAME_TYPES.includes(gameType as GameType)) fail(400, '请选择小游戏类型')
    game = await generateGame(gameType as GameType, input.game?.topic)
    if (game.type === 'semantic_word') {
      game.title = '纯猜词挑战'
      game.prompt = '输入一个词，系统只按语义接近程度计分。没有提示，也不限次数。'
      delete game.hint
      delete game.category
    }
    const fee = Number(input.game?.entryFee)
    game.entryFee = Number.isFinite(fee) && fee > 0 ? Math.min(1000, Math.max(1, Math.round(fee))) : 0
  }
  const body = game ? game.prompt : String(input.body ?? '').trim().slice(0, 5000)
  const format = game ? 'text' : input.format === 'markdown' || input.format === 'html' ? input.format : 'text'
  const title = game ? game.title : String(input.title ?? '').trim().slice(0, 80)
  const rawImages = game ? [] : [...new Set((input.images ?? []).map(String))].slice(0, 9)
  let video: VideoInfo | undefined
  if (!game && input.video?.url) {
    const [owned] = await filterOwnedUploadUrls(authorId, [String(input.video.url)], ['video'])
    if (!owned) fail(400, '视频上传记录无效，请重新上传')
    video = { ...input.video, url: owned }
  }
  let images: string[]
  if (opts.allowExternalImages) {
    const localUrls = rawImages.filter((u) => u.startsWith('/api/uploads/'))
    const externalUrls = rawImages.filter((u) => /^https:\/\/[^\s]+$/i.test(u) && !u.includes('@'))
    const owned = await filterOwnedUploadUrls(authorId, localUrls, ['post'])
    images = [...owned, ...externalUrls].slice(0, 9)
  } else {
    images = await filterOwnedUploadUrls(authorId, rawImages, ['post'])
  }
  const visibility = input.visibility === 'friends' ? 'friends' : 'public'
  const contentHash = createHash('sha256').update(`${body}|${[...images].sort().join(',')}|${video?.url ?? ''}`).digest('hex')
  if (kind === 'blog') {
    await assertNotDuplicate(authorId, contentHash).catch((e) => fail(409, e instanceof Error ? e.message : '相似内容已发过'))
  }
  const autoCards = await buildLinkCards(body).catch(() => [])
  const linkCards = cleanLinkCards([...(opts.linkCards ?? []), ...autoCards])
  const now = new Date().toISOString()
  const postTags = cleanTagRefs(input.tags).map((t) => t.tag)
  const inferredIndustry = await classifyIndustry({
    bio: body.slice(0, 1500),
    tags: postTags,
  }).catch(() => inferIndustry({ bio: body.slice(0, 1500), tags: postTags }))
  const similar = kind === 'blog' && body
    ? await searchPostVectors(body, 3).catch(() => [])
    : []
  const closest = similar[0]
  let findMatchIds: string[] | undefined
  if (kind === 'find_people') {
    findMatchIds = await matchFindPost(authorId, body).catch(() => [])
  }

  const doc: PostDoc = {
    id: randomUUID(),
    authorId,
    type,
    ...(kind !== 'blog' ? { kind } : {}),
    ...(game ? { game } : {}),
    visibility,
    ...(title ? { title } : {}),
    body,
    format,
    images,
    ...(video ? { video } : {}),
    contentHash,
    tags: cleanTagRefs(input.tags),
    ...(opts.automation ? { automation: opts.automation } : {}),
    ...(linkCards.length ? { linkCards } : {}),
    ...(inferredIndustry.id !== 'other' ? { industryIds: [inferredIndustry.id] } : {}),
    ...(closest && closest.similarity >= 0.84
      ? { similarity: { postId: closest.postId, score: closest.similarity } }
      : {}),
    ...(kind === 'find_people' ? { findMatchIds, findMatchesAt: now } : {}),
    likeCount: 0,
    commentCount: 0,
    createdAt: now,
    updatedAt: now,
  }

  if (type === 'note') {
    if (!body && !images.length && !video) fail(400, '写点内容、加张图片或上传视频')
  }
  if (kind === 'find_people' && body.length < 8) fail(400, '请描述你想找的人，至少 8 个字')

  if (type === 'tag_verify') {
    const claim = input.claim
    const category = claim?.category
    const tag = claim?.tag?.trim()
    if (!category || !tag || !card.tagGroups?.[category]?.includes(tag)) {
      fail(400, '只能为名片上已有的标签申请认证')
    }
    if (body.length < 30) fail(400, '请写至少 30 字的凭据说明：做过什么、成果如何')
    const meta = syncTagMeta(card.tagGroups, card.tagMeta)[tagMetaKey(category, tag)]
    const fromLevel = (meta?.level ?? 1) as TagItemLevel
    if (fromLevel >= TAG_LEVEL_MAX) fail(400, '这个标签已经是最高等级')
    const toLevel = (fromLevel + 1) as TagItemLevel

    // 自觉认证：发布即生效，不做人工审核，也不要求好友背书
    doc.tagClaim = { category, tag, fromLevel, toLevel, status: 'approved', endorsementCount: 0 }
    doc.tags = [{ category, tag }]
  }

  if (type === 'service_offer' || type === 'service_request') {
    if (!title) fail(400, type === 'service_offer' ? '请填写服务名称' : '请填写需求标题')
    doc.service = cleanService(type, input.service)
  }

  let upgradedMeta: ReturnType<typeof syncTagMeta> | null = null
  if (doc.tagClaim) {
    const { category, tag, toLevel } = doc.tagClaim
    const meta = syncTagMeta(card.tagGroups, card.tagMeta)
    const key = tagMetaKey(category, tag)
    if ((meta[key]?.level ?? 1) < toLevel) {
      upgradedMeta = { ...meta, [key]: verifiedTagLevel(toLevel, doc.id) }
      const gain = tagValueGain(meta, upgradedMeta)
      if (gain > 0) doc.tagClaim.valueGain = gain
    }
  }

  await posts.insertOne(doc)
  schedulePostEmbedding(doc)
  if (inferredIndustry.id !== 'other') {
    void recordCareerEvent(
      authorId,
      closest && closest.similarity >= 0.92 ? 'similar_post' : closest && closest.similarity >= 0.84 ? 'medium_post' : 'post',
      doc.id,
    ).catch(() => {})
  }
  if (game) {
    await createGameContest(doc.id, authorId, game.type, game.entryFee, now).catch((e) =>
      console.error('[game] create contest failed', e),
    )
  }

  if (upgradedMeta) {
    await cards.updateOne({ userId: authorId }, { $set: { tagMeta: upgradedMeta, updatedAt: now } })
  }

  const [hydrated] = await hydratePosts([doc], authorId)
  return hydrated!
}

async function authorMap(ids: string[]): Promise<Map<string, PostAuthor>> {
  const unique = [...new Set(ids.filter(Boolean))]
  const [people, sponsors, cards] = await Promise.all([
    resolvePeople(unique),
    sponsorMapForUsers(unique),
    getUserCardsByIds(unique),
  ])
  const map = new Map<string, PostAuthor>()
  for (const [id, p] of people) {
    const sponsor = sponsors.get(id)
    const card = cards.get(id)
    const industryId = card
      ? card.industryId ??
        inferIndustry({ role: card.role, bio: card.bio, scene: card.scene, tags: Object.values(card.tagGroups ?? {}).flat() }).id
      : 'other'
    const industryName = industryNode(industryId)?.name
    map.set(id, {
      id, name: p.name, image: p.image, bio: p.bio, role: p.role,
      ...(industryName ? { industryName } : {}),
      ...(sponsor ? { sponsor: { id: sponsor.id, name: sponsor.name, logo: sponsor.logo } } : {}),
    })
  }
  return map
}

/** 兼容历史博客：首次读取时补齐正文 URL 卡片，并异步写回 */
async function hydrateMissingLinkCards(items: ClientPost[]): Promise<void> {
  const targets = items
    .filter((p) => !p.game && !p.linkCards?.length && /https?:\/\/[^\s]+/i.test(p.body))
    .slice(0, 6)
  if (!targets.length) return
  const { posts } = await collections()
  await Promise.all(
    targets.map(async (item) => {
      try {
        const cards = await buildLinkCards(item.body)
        if (!cards.length) return
        item.linkCards = cleanLinkCards(cards)
        await posts.updateOne({ id: item.id }, { $set: { linkCards: item.linkCards } })
      } catch {
        /* 单个链接失败不影响其它帖子 */
      }
    }),
  )
}

export async function hydratePosts(docs: PostDoc[], viewerId: string | null): Promise<ClientPost[]> {
  if (!docs.length) return []
  const { posts, likes, endorsements } = await collections()
  const hidden = await hiddenUserIds(viewerId)
  const visible = docs.filter((d) => !hidden.has(d.authorId))
  const ids = visible.map((d) => d.id)
  const verifyIds = visible.filter((d) => d.type === 'tag_verify').map((d) => d.id)

  const findDocs = visible.filter((d) => d.kind === 'find_people')
  await ensureFindPostMatches(findDocs)
  const findMatchIds = new Map<string, Set<string>>()
  for (const doc of findDocs) {
    if (doc.findMatchIds?.length) findMatchIds.set(doc.id, new Set(doc.findMatchIds))
  }
  if (findDocs.length) {
    const db = await getDb()
    const events = await db
      .collection<{ postId: string; userId: string }>('find_match_events')
      .find({ postId: { $in: findDocs.map((d) => d.id) } })
      .toArray()
    for (const event of events) {
      const set = findMatchIds.get(event.postId) ?? new Set<string>()
      set.add(event.userId)
      findMatchIds.set(event.postId, set)
    }
  }
  const matchedAuthorIds = [...new Set([...findMatchIds.values()].flatMap((set) => [...set]))]
    .filter((id) => !hidden.has(id))

  const [authors, myLikes, myEndorse, endorseRows, friends] = await Promise.all([
    authorMap([...new Set([...visible.map((d) => d.authorId), ...matchedAuthorIds])]),
    viewerId ? likes.find({ userId: viewerId, postId: { $in: ids } }).toArray() : Promise.resolve([]),
    viewerId && verifyIds.length
      ? endorsements.find({ userId: viewerId, postId: { $in: verifyIds } }).toArray()
      : Promise.resolve([]),
    verifyIds.length
      ? endorsements.find({ postId: { $in: verifyIds } }).sort({ createdAt: 1 }).limit(200).toArray()
      : Promise.resolve([]),
    viewerId ? listPeerIds(viewerId) : Promise.resolve([] as string[]),
  ])
  const likedSet = new Set(myLikes.map((l) => l.postId))
  const endorsedSet = new Set(myEndorse.map((e) => e.postId))
  const friendSet = new Set(friends)
  const endorserAuthors = await authorMap([...new Set(endorseRows.map((e) => e.userId))])

  const careerValues = viewerId
    ? await careerValuesForPosts(viewerId, visible.map((d) => ({ id: d.id, body: d.body, title: d.title, industryIds: d.industryIds }))).catch(() => new Map())
    : new Map()
  const out: ClientPost[] = []
  for (const d of visible) {
    const author = authors.get(d.authorId)
    if (!author) continue
    const { deletedAt: _omit, game: gameDoc, ...rest } = d
    const inferred = d.industryIds?.length
      ? d.industryIds
      : (() => {
          const hit = inferIndustry({
            bio: d.body.slice(0, 1500),
            tags: (d.tags ?? []).map((t) => t.tag),
          })
          return hit.id !== 'other' ? [hit.id] : []
        })()
    let game: Omit<GameDoc, 'answer'> | undefined
    if (gameDoc) {
      const { answer: _secret, ...publicGame } = gameDoc
      game = publicGame
      if (game.type === 'semantic_word') {
        game.title = '纯猜词挑战'
        game.prompt = '输入一个词，系统只按语义接近程度计分。没有提示，也不限次数。'
        delete game.hint
        delete game.category
      }
    }
    let tagClaim = d.tagClaim
    if (tagClaim && claimExpired(d)) {
      tagClaim = { ...tagClaim, status: 'expired' }
      void posts.updateOne({ id: d.id, 'tagClaim.status': 'pending' }, { $set: { 'tagClaim.status': 'expired' } })
    }
    const isAuthor = viewerId === d.authorId
    out.push({
      ...rest,
      ...(inferred.length ? { industryIds: inferred } : {}),
      ...(game ? { game } : {}),
      ...(tagClaim ? { tagClaim } : {}),
      ...(d.kind === 'find_people'
        ? {
            findMatches: [...(findMatchIds.get(d.id) ?? [])]
              .map((id) => authors.get(id))
              .filter((a): a is PostAuthor => Boolean(a))
              .slice(0, 10),
          }
        : {}),
      author,
      ...(careerValues.get(d.id) ? { careerValue: careerValues.get(d.id) } : {}),
      ...(tagClaim
        ? {
            requiredEndorsements: requiredEndorsementsFor(tagClaim.toLevel),
            endorsers: endorseRows
              .filter((e) => e.postId === d.id)
              .map((e) => endorserAuthors.get(e.userId))
              .filter((a): a is PostAuthor => Boolean(a))
              .slice(0, 8),
          }
        : {}),
      viewer: {
        liked: likedSet.has(d.id),
        endorsed: endorsedSet.has(d.id),
        canEndorse: Boolean(
          viewerId &&
            !isAuthor &&
            tagClaim?.status === 'pending' &&
            friendSet.has(d.authorId) &&
            !endorsedSet.has(d.id),
        ),
        canContact: Boolean(
          viewerId && !isAuthor && d.service?.status === 'open' &&
            (d.type === 'service_offer' || d.type === 'service_request'),
        ),
        isAuthor,
      },
    })
  }
  const repostIds = [...new Set(visible.map((d) => d.repostOf).filter((x): x is string => Boolean(x)))]
  if (repostIds.length) {
    const originals = await posts.find({ id: { $in: repostIds }, deletedAt: { $exists: false } }).toArray()
    const originalAuthors = await authorMap([...new Set(originals.map((d) => d.authorId))])
    const byId = new Map(originals.map((d) => [d.id, d]))
    const byPost = new Map(out.map((p) => [p.id, p]))
    for (const d of visible) {
      if (!d.repostOf) continue
      const original = byId.get(d.repostOf)
      if (!original) continue
      const item = byPost.get(d.id)
      const author = originalAuthors.get(original.authorId)
      if (!item || !author) continue
      item.repost = {
        id: original.id,
        body: original.body,
        format: original.format,
        author,
        relationDegree: await relationDegree(d.authorId, original.authorId),
      }
    }
  }
  await hydrateMissingLinkCards(out)
  scheduleLinkImageBackfill(out)
  return out
}

let linkImageBackfillRunning = false

/** 旧卡片没有配图时后台补一次并写回，不阻塞本次响应 */
function scheduleLinkImageBackfill(items: ClientPost[]) {
  if (linkImageBackfillRunning) return
  const targets = items.filter((i) => i.linkCards?.some((c) => !c.image)).slice(0, 12)
  if (!targets.length) return
  linkImageBackfillRunning = true
  void (async () => {
    const { posts } = await collections()
    for (const item of targets) {
      try {
        const cards = await attachLinkImages(item.linkCards ?? [])
        if (cards.some((c, idx) => c.image && !item.linkCards?.[idx]?.image)) {
          await posts.updateOne({ id: item.id }, { $set: { linkCards: cards } })
        }
      } catch {
        // 单个站点抓取失败不影响其它卡片
      }
    }
  })().finally(() => {
    linkImageBackfillRunning = false
  })
}

/**
 * 可见性：公开博客所有人可见；仅好友可见的只给作者本人和直接好友。
 * following：我关注的人 + 好友 + 自己；discover：全站公开；author：某个人的主页。
 */
/** 记录一次阅读（同一用户/IP 只算一次），作者自己不计入 */
export async function recordPostView(postId: string, viewerId: string | null, ip: string): Promise<void> {
  const { posts } = await collections()
  const doc = await posts.findOne({ id: postId, deletedAt: { $exists: false } })
  if (!doc) return
  if (viewerId && viewerId === doc.authorId) return
  const viewerKey = viewerId
    ? `u:${viewerId}`
    : `ip:${createHash('sha1').update(ip || 'unknown').digest('hex').slice(0, 16)}`
  const db = await getDb()
  try {
    await db
      .collection<PostViewDoc>('post_views')
      .insertOne({ postId, userId: viewerId, viewerKey, createdAt: new Date().toISOString() })
  } catch (e) {
    if (isDup(e)) return
    throw e
  }
  await posts.updateOne({ id: postId }, { $inc: { viewCount: 1 } })
  await creditSponsorRevenue(doc.authorId, postId, 'read', viewerKey).catch(() => {})
}

export type PostReader = { id: string; name: string; image: string; role: string; readAt: string }

/** 作者查看谁读过：只返回登录用户，最多 200 条 */
export async function listPostReaders(postId: string, requesterId: string): Promise<PostReader[]> {
  const { posts } = await collections()
  const doc = await posts.findOne({ id: postId, deletedAt: { $exists: false } })
  if (!doc) fail(404, '博客不存在')
  if (doc.authorId !== requesterId) fail(403, '只有作者可以查看读者')
  const db = await getDb()
  const rows = await db
    .collection<PostViewDoc>('post_views')
    .find({ postId, userId: { $ne: null } })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray()
  const people = await authorMap([...new Set(rows.map((r) => r.userId!).filter(Boolean))])
  return rows
    .map((r) => {
      const a = r.userId ? people.get(r.userId) : null
      return a ? { ...a, readAt: r.createdAt } : null
    })
    .filter((x): x is PostReader => Boolean(x))
}

export async function listFeed(opts: {
  viewerId: string | null
  mode: FeedMode
  authorId?: string
  type?: PostType
  serviceOpenOnly?: boolean
  cursor?: string
  limit?: number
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
    let industryId = card?.industryId || (card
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
  let deduped = hydrated
  if (opts.mode !== 'author') {
    const out: ClientPost[] = []
    let lastAuthor = ''
    let streak = 0
    for (const p of hydrated) {
      if (p.author.id === lastAuthor) streak += 1
      else { lastAuthor = p.author.id; streak = 1 }
      if (streak <= 2) out.push(p)
    }
    deduped = out
  }
  return {
    posts: deduped,
    nextCursor: docs.length > fetchLimit && last ? `${last.createdAt}|${last.id}` : null,
  }
}

async function loadVisiblePost(postId: string, viewerId: string | null): Promise<PostDoc> {
  const { posts } = await collections()
  const doc = await posts.findOne({ id: postId, deletedAt: { $exists: false } })
  if (!doc) fail(404, '内容不存在或已删除')
  if (viewerId && viewerId !== doc.authorId && (await isBlockedEitherWay(viewerId, doc.authorId))) {
    fail(404, '内容不存在或已删除')
  }
  if (doc.visibility === 'friends' && viewerId !== doc.authorId) {
    if (!viewerId || !(await listPeerIds(viewerId)).includes(doc.authorId)) {
      fail(403, '仅作者的直接好友可见')
    }
  }
  return doc
}

export async function getPost(postId: string, viewerId: string | null): Promise<ClientPost> {
  const doc = await loadVisiblePost(postId, viewerId)
  const readIndustry =
    doc.industryIds?.[0] ??
    inferIndustry({ bio: doc.body.slice(0, 1500), tags: doc.tags.map((t) => t.tag) }).id
  let readInfluence = 0
  if (viewerId && viewerId !== doc.authorId && readIndustry !== 'other') {
    readInfluence = await recordCareerEvent(viewerId, 'read', postId).catch(() => 0)
  }
  const [hydrated] = await hydratePosts([doc], viewerId)
  if (!hydrated) fail(404, '内容不存在或已删除')
  return { ...hydrated, readInfluence }
}

/** 转发：生成一条引用原帖的新博客 */
export async function createRepost(postId: string, userId: string, comment = ''): Promise<ClientPost> {
  const { posts } = await collections()
  const source = await posts.findOne({ id: postId, deletedAt: { $exists: false } })
  if (!source) fail(404, '原博客不存在或已删除')
  const rootId = source.repostOf ?? source.id
  const root = rootId === source.id ? source : await posts.findOne({ id: rootId, deletedAt: { $exists: false } })
  if (!root) fail(404, '原博客不存在或已删除')
  if (root.authorId === userId) fail(400, '不能转发自己的博客')
  const now = new Date().toISOString()
  const doc: PostDoc = {
    id: randomUUID(),
    authorId: userId,
    type: 'note',
    visibility: 'public',
    body: comment.trim().slice(0, 140),
    format: 'text',
    images: [],
    tags: [],
    repostOf: rootId,
    likeCount: 0,
    commentCount: 0,
    createdAt: now,
    updatedAt: now,
  }
  await posts.insertOne(doc)
  schedulePostEmbedding(doc)
  void recordCareerEvent(userId, 'post', doc.id).catch(() => {})
  const [hydrated] = await hydratePosts([doc], userId)
  if (!hydrated) fail(500, '转发失败')
  return hydrated
}

async function relationDegree(a: string, b: string): Promise<1 | 2 | 3 | undefined> {
  if (a === b) return undefined
  const adj = buildAdjacency(await loadAllConnections())
  const dist = new Map<string, number>([[a, 0]])
  let frontier = [a]
  for (let d = 1; d <= 3; d++) {
    const next: string[] = []
    for (const id of frontier) {
      for (const edge of adj.get(id) ?? []) {
        if (dist.has(edge.peer)) continue
        if (edge.peer === b) return d as 1 | 2 | 3
        dist.set(edge.peer, d)
        next.push(edge.peer)
      }
    }
    frontier = next
  }
  return undefined
}

export async function deletePost(postId: string, userId: string): Promise<void> {
  const { posts } = await collections()
  const doc = await posts.findOne({ id: postId, deletedAt: { $exists: false } })
  if (!doc) fail(404, '内容不存在或已删除')
  if (doc.authorId !== userId) fail(403, '只能删除自己的博客')
  const now = new Date().toISOString()
  await posts.updateOne(
    { id: postId },
    {
      $set: {
        deletedAt: now,
        updatedAt: now,
        ...(doc.tagClaim?.status === 'pending' ? { 'tagClaim.status': 'expired' as const } : {}),
      },
    },
  )
  void deletePostEmbedding(postId).catch(() => {})
}

export async function updatePost(
  postId: string,
  userId: string,
  input: Partial<Pick<CreatePostInput, 'body' | 'format' | 'images' | 'visibility'>>,
): Promise<ClientPost> {
  const { posts } = await collections()
  const doc = await posts.findOne({ id: postId, deletedAt: { $exists: false } })
  if (!doc) fail(404, '内容不存在或已删除')
  if (doc.authorId !== userId) fail(403, '只能编辑自己的博客')
  const body = input.body === undefined ? doc.body : String(input.body).trim().slice(0, 5000)
  if (!body) fail(400, '正文不能为空')
  const format = input.format === 'markdown' || input.format === 'html' ? input.format : 'text'
  const images = input.images === undefined
    ? doc.images
    : await filterOwnedUploadUrls(userId, [...new Set(input.images.map(String))].slice(0, 9), ['post'])
  const visibility = input.visibility === 'friends' ? 'friends' : 'public'
  const updatedAt = new Date().toISOString()
  const linkCards = cleanLinkCards(await buildLinkCards(body).catch(() => []))
  await posts.updateOne(
    { id: postId },
    { $set: { body, format, images, visibility, linkCards, updatedAt } },
  )
  schedulePostEmbedding({ ...doc, body, format, images, visibility, linkCards, updatedAt })
  return getPost(postId, userId)
}

export async function setServiceStatus(postId: string, userId: string, status: 'open' | 'closed') {
  const { posts } = await collections()
  const res = await posts.updateOne(
    { id: postId, authorId: userId, service: { $exists: true }, deletedAt: { $exists: false } },
    { $set: { 'service.status': status, updatedAt: new Date().toISOString() } },
  )
  if (!res.matchedCount) fail(404, '内容不存在或不是服务博客')
}

export async function likePost(postId: string, userId: string): Promise<number> {
  const doc = await loadVisiblePost(postId, userId)
  const { posts, likes } = await collections()
  try {
    await likes.insertOne({ postId, userId, createdAt: new Date().toISOString() })
  } catch (e) {
    if (isDup(e)) return 0
    throw e
  }
  await posts.updateOne({ id: postId }, { $inc: { likeCount: 1 } })
  const postIndustry = doc.industryIds?.[0] ?? inferIndustry({ bio: doc.body.slice(0, 1500), tags: doc.tags.map((t) => t.tag) }).id
  let influence = 0
  if (postIndustry !== 'other' && userId !== doc.authorId) {
    influence = await recordCareerEvent(userId, 'like', postId).catch(() => 0)
  }
  await creditSponsorRevenue(doc.authorId, postId, 'like', userId).catch(() => {})
  void notify({
    userId: doc.authorId,
    type: 'post_like',
    actorId: userId,
    text: (doc.title || doc.body).slice(0, 40),
    link: `/p/${postId}`,
  })
  return influence
}

export async function unlikePost(postId: string, userId: string): Promise<void> {
  const { posts, likes } = await collections()
  const res = await likes.deleteOne({ postId, userId })
  if (res.deletedCount) await posts.updateOne({ id: postId, likeCount: { $gt: 0 } }, { $inc: { likeCount: -1 } })
}

export async function addComment(
  postId: string,
  userId: string,
  bodyRaw: string,
  parentIdRaw?: string,
): Promise<ClientComment> {
  const doc = await loadVisiblePost(postId, userId)
  const body = bodyRaw.trim().slice(0, 500)
  if (!body) fail(400, '评论不能为空')
  if (!(await rateLimit(`comment:${userId}`, 60, HOUR))) fail(429, '评论太频繁了，稍后再试')

  const { posts, comments } = await collections()
  let parent: CommentDoc | null = null
  if (parentIdRaw) {
    parent = await comments.findOne({ id: parentIdRaw, postId, deletedAt: { $exists: false } })
    if (!parent) fail(404, '要回复的评论不存在')
  }
  // 只保留一层回复：回复「回复」时挂到同一条顶层评论下
  const row: CommentDoc = {
    id: randomUUID(),
    postId,
    authorId: userId,
    ...(parent ? { parentId: parent.parentId ?? parent.id } : {}),
    body,
    createdAt: new Date().toISOString(),
  }
  await comments.insertOne(row)
  await posts.updateOne({ id: postId }, { $inc: { commentCount: 1 } })
  if (doc.industryIds?.length && userId !== doc.authorId) void recordCareerEvent(userId, 'comment', postId).catch(() => {})

  void notify({ userId: doc.authorId, type: 'post_comment', actorId: userId, text: body.slice(0, 60), link: `/p/${postId}` })
  if (parent && parent.authorId !== doc.authorId) {
    void notify({ userId: parent.authorId, type: 'post_comment', actorId: userId, text: body.slice(0, 60), link: `/p/${postId}` })
  }
  const [hydrated] = await hydrateComments([row], userId, doc.authorId, parent ? [parent] : [])
  return hydrated!
}

async function hydrateComments(
  rows: CommentDoc[],
  viewerId: string | null,
  postAuthorId: string,
  extraParents: CommentDoc[] = [],
): Promise<ClientComment[]> {
  const parentsById = new Map([...rows, ...extraParents].map((r) => [r.id, r]))
  const authors = await authorMap([
    ...new Set([...rows, ...extraParents].map((r) => r.authorId)),
  ])
  const db = await getDb()
  const ids = rows.map((r) => r.id)
  const likeRows = ids.length
    ? await db.collection<CommentLikeDoc>('comment_likes').find({ commentId: { $in: ids } }).toArray()
    : []
  const likeCount = new Map<string, number>()
  const likedSet = new Set<string>()
  for (const l of likeRows) {
    likeCount.set(l.commentId, (likeCount.get(l.commentId) ?? 0) + 1)
    if (viewerId && l.userId === viewerId) likedSet.add(l.commentId)
  }
  return rows
    .map((r) => {
      const author = authors.get(r.authorId)
      if (!author) return null
      const parent = r.parentId ? parentsById.get(r.parentId) : undefined
      const parentAuthor = parent ? authors.get(parent.authorId) : undefined
      return {
        id: r.id,
        postId: r.postId,
        author,
        replyTo: parent && parentAuthor ? { id: parent.id, name: parentAuthor.name } : null,
        body: r.body,
        createdAt: r.createdAt,
        canDelete: Boolean(viewerId && (viewerId === r.authorId || viewerId === postAuthorId)),
        likeCount: likeCount.get(r.id) ?? 0,
        liked: likedSet.has(r.id),
      }
    })
    .filter((c): c is ClientComment => c !== null)
}

export async function listComments(postId: string, viewerId: string | null): Promise<ClientComment[]> {
  const doc = await loadVisiblePost(postId, viewerId)
  const { comments } = await collections()
  const hidden = [...(await hiddenUserIds(viewerId))]
  const rows = await comments
    .find({ postId, deletedAt: { $exists: false }, ...(hidden.length ? { authorId: { $nin: hidden } } : {}) })
    .sort({ createdAt: 1 })
    .limit(200)
    .toArray()
  return hydrateComments(rows, viewerId, doc.authorId)
}

export async function toggleCommentLike(
  postId: string,
  commentId: string,
  userId: string,
): Promise<{ liked: boolean; likeCount: number }> {
  await loadVisiblePost(postId, userId)
  if (!(await rateLimit(`comment-like:${userId}`, 60, MINUTE))) fail(429, '操作太频繁，稍后再试')
  const { comments } = await collections()
  const row = await comments.findOne({ id: commentId, postId, deletedAt: { $exists: false } })
  if (!row) fail(404, '评论不存在')
  const db = await getDb()
  const col = db.collection<CommentLikeDoc>('comment_likes')
  let liked = false
  try {
    await col.insertOne({ commentId, userId, createdAt: new Date().toISOString() })
    liked = true
  } catch (e) {
    if (!isDup(e)) throw e
    await col.deleteOne({ commentId, userId })
  }
  await comments.updateOne(
    { id: commentId },
    { $inc: { likeCount: liked ? 1 : -1 } },
  )
  const fresh = await comments.findOne({ id: commentId })
  return { liked, likeCount: Math.max(0, fresh?.likeCount ?? 0) }
}

export async function deleteComment(postId: string, commentId: string, userId: string): Promise<void> {
  const { posts, comments } = await collections()
  const [post, row] = await Promise.all([
    posts.findOne({ id: postId }),
    comments.findOne({ id: commentId, postId, deletedAt: { $exists: false } }),
  ])
  if (!post || !row) fail(404, '评论不存在')
  if (row.authorId !== userId && post.authorId !== userId) fail(403, '无权删除这条评论')
  await comments.updateOne({ id: commentId }, { $set: { deletedAt: new Date().toISOString() } })
  await posts.updateOne({ id: postId, commentCount: { $gt: 0 } }, { $inc: { commentCount: -1 } })
}

/** 背书：只有作者的直接好友可以；人数达标的那一次请求负责升级标签 */
export async function endorsePost(postId: string, userId: string): Promise<ClientPost> {
  const { posts, endorsements, cards } = await collections()
  const doc = await posts.findOne({ id: postId, type: 'tag_verify', deletedAt: { $exists: false } })
  if (!doc?.tagClaim) fail(404, '认证申请不存在')
  if (doc.authorId === userId) fail(400, '不能为自己背书')
  if (claimExpired(doc) || doc.tagClaim.status !== 'pending') fail(409, '这条认证申请已结束')
  if (await isBlockedEitherWay(userId, doc.authorId)) fail(403, '当前无法为对方背书')
  if (!(await listPeerIds(userId)).includes(doc.authorId)) fail(403, '只有对方的直接好友才能背书')

  try {
    await endorsements.insertOne({ postId, userId, createdAt: new Date().toISOString() })
  } catch (e) {
    if (isDup(e)) fail(409, '你已经背书过了')
    throw e
  }
  await posts.updateOne({ id: postId }, { $inc: { 'tagClaim.endorsementCount': 1 } })

  const required = requiredEndorsementsFor(doc.tagClaim.toLevel)
  // 用状态做条件：并发背书时只有一个请求能把 pending 翻成 approved
  const approved = await posts.findOneAndUpdate(
    { id: postId, 'tagClaim.status': 'pending', 'tagClaim.endorsementCount': { $gte: required } },
    { $set: { 'tagClaim.status': 'approved', updatedAt: new Date().toISOString() } },
    { returnDocument: 'after' },
  )

  const { category, tag, toLevel } = doc.tagClaim
  if (approved) {
    const card = await cards.findOne({ userId: doc.authorId })
    if (card?.tagGroups?.[category]?.includes(tag)) {
      const meta = syncTagMeta(card.tagGroups, card.tagMeta)
      const key = tagMetaKey(category, tag)
      if ((meta[key]?.level ?? 1) < toLevel) {
        meta[key] = verifiedTagLevel(toLevel, postId)
        await cards.updateOne(
          { userId: doc.authorId },
          { $set: { tagMeta: meta, updatedAt: new Date().toISOString() } },
        )
      }
    }
    void notify({ userId: doc.authorId, type: 'tag_upgraded', text: tag, link: `/p/${postId}` })
  } else {
    void notify({ userId: doc.authorId, type: 'endorse', actorId: userId, text: tag, link: `/p/${postId}` })
  }
  return getPost(postId, userId)
}

export async function countUserPosts(authorId: string, viewerId: string | null): Promise<number> {
  const { posts } = await collections()
  const canSeeFriends =
    viewerId === authorId || (viewerId ? (await listPeerIds(viewerId)).includes(authorId) : false)
  return posts.countDocuments({
    authorId,
    deletedAt: { $exists: false },
    ...(canSeeFriends ? {} : { visibility: 'public' as const }),
  })
}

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
    const rows = (await posts.find({ id: { $in: hits.map((h) => h.postId) }, deletedAt: { $exists: false } }).toArray()) as PostDoc[]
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
