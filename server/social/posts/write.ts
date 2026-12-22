import { DAILY_POST } from '@/lib/starRewards'
import { awardDaily } from '@server/pet/rewards'
import { createHash, randomUUID } from 'node:crypto'
import { fail } from '@server/errors'
import { getUserCard } from '@server/profile/cardRepository'
import { DAY, rateLimit } from '@server/rateLimit'
import { filterOwnedUploadUrls } from '@server/uploads/store'
import { TAG_CATEGORIES, cleanCustomTag, type TagCategory } from '@/data/presetTags'
import {
  GAME_TYPES,
  POST_TYPES,
  type ClientPost,
  type CreatePostInput,
  type GameType,
  type PostDoc,
  type PostTagRef,
  type PostType,
  type ServiceInfo,
  type VideoInfo,
} from '@/types/post'
import { buildLinkCards } from '@server/news/linkImage'
import { assertCanPublish, assertNotDuplicate } from '@server/moderation/store'
import { generateGame } from '@server/games/generate'
import { createGameContest } from '@server/games/contest'
import { schedulePostEmbedding, searchPostVectors } from '@server/search/postEmbeddings'
import { matchFindPost } from '@server/search/findPostMatches'
import { recordCareerEvent, scheduleCareerRefresh } from '@server/career'
import { rankPostIndustries } from '@server/industry/matching'
import { industryWork, scheduleIndustryWork } from '@server/industry/ingestBlog'
import { recordPublishEarning } from './engagement'
import { collections } from './store'
import { cleanLinkCards } from './rules'
import { hydratePosts } from './hydrate'
import { getPost, loadVisiblePost } from './read'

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

/** 解析可选发布时间；非法或超窗返回 null（由调用方决定报错文案） */
export function parsePostCreatedAt(raw: unknown): string | null {
  if (raw == null || raw === '') return null
  const s = String(raw).trim()
  const ts = Date.parse(s)
  if (!Number.isFinite(ts)) return null
  // 造数据可回填历史；允许轻微时钟误差；拒绝太远的未来
  const min = Date.parse('2000-01-01T00:00:00.000Z')
  const max = Date.now() + 60 * 60_000
  if (ts < min || ts > max) return null
  return new Date(ts).toISOString()
}

export async function createPost(
  authorId: string,
  input: Partial<CreatePostInput>,
  opts: {
    automation?: PostDoc['automation']
    linkCards?: PostDoc['linkCards']
    allowExternalImages?: boolean
    /** 指定发帖时间（ISO），用于造数回填；默认现在 */
    createdAt?: string
  } = {},
): Promise<ClientPost> {
  if (!(await rateLimit(`post:${authorId}`, 30, DAY))) fail(429, '今天发得太多了，明天再来')
  await assertCanPublish(authorId).catch((e) => fail(429, e instanceof Error ? e.message : '发布太快了'))
  const kind = input.kind === 'game' ? 'game' : input.kind === 'find_people' ? 'find_people' : 'blog'
  const type = kind === 'game' || kind === 'find_people' ? 'note' : POST_TYPES.includes(input.type as PostType) ? (input.type as PostType) : null
  if (!type) fail(400, '未知的博客类型')

  const card = await getUserCard(authorId)
  if (!card) fail(400, '请先完善名片再发布')

  const { posts } = await collections()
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
  const autoCards = visibility === 'public' && !opts.linkCards?.length ? await buildLinkCards(body).catch(() => []) : []
  const linkCards = cleanLinkCards([...(opts.linkCards ?? []), ...autoCards])
  const now = new Date().toISOString()
  const createdAt = (opts.createdAt ? parsePostCreatedAt(opts.createdAt) : null) ?? now
  const postTags = cleanTagRefs(input.tags).map((t) => t.tag)
  const isPublic = visibility === 'public'
  const [hits, similar] = await Promise.all([
    isPublic && kind !== 'game' ? rankPostIndustries({
      body,
      title: title || undefined,
      tags: postTags,
    }, {
      purpose: opts.automation ? 'automation_post_industry_vector' : 'post_industry_vector',
      meta: {
        userId: authorId,
        kind,
        ...(opts.automation?.taskId ? { taskId: opts.automation.taskId } : {}),
        ...(opts.automation?.kind ? { automationKind: opts.automation.kind } : {}),
      },
    }) : [],
    isPublic && kind === 'blog' && body ? searchPostVectors(body, 3, true).catch(() => []) : [],
  ])
  const industryIds = hits?.map(row => row.id) ?? []
  const closest = similar[0]
  let findMatchIds: string[] | undefined
  if (isPublic && kind === 'find_people') {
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
    ...(industryIds.length && hits ? { industryIds, industryScores: hits } : {}),
    ...(isPublic && kind === 'blog' ? {
      publicRevisionAt: new Date().toISOString(),
      industryWork: industryWork(false, hits === null ? 'unavailable' : false),
    } : {}),
    ...(closest && closest.similarity >= 0.84
      ? { similarity: { postId: closest.postId, score: closest.similarity } }
      : {}),
    ...(kind === 'find_people' ? { findMatchIds, findMatchesAt: createdAt } : {}),
    likeCount: 0,
    commentCount: 0,
    createdAt,
    updatedAt: createdAt,
  }

  if (type === 'note') {
    if (!body && !images.length && !video) fail(400, '写点内容、加张图片或上传视频')
  }
  if (kind === 'find_people' && body.length < 8) fail(400, '请描述你想找的人，至少 8 个字')

  if (type === 'tag_verify') {
    fail(400, '标签认证已下线，请发布普通笔记')
  }

  if (type === 'service_offer' || type === 'service_request') {
    if (!title) fail(400, type === 'service_offer' ? '请填写服务名称' : '请填写需求标题')
    doc.service = cleanService(type, input.service)
  }

  await posts.insertOne(doc)
  schedulePostEmbedding(doc)
  if (kind === 'blog') {
    void scheduleIndustryWork(doc)
    const earning = recordPublishEarning(doc)
    if (isPublic && !opts.automation && body.length >= DAILY_POST) {
      // Include the publish points before freezing this week's influence tier.
      await earning
      await awardDaily(authorId, new Date(doc.createdAt))
    }
  }
  if (industryIds.length) {
    void recordCareerEvent(
      authorId,
      closest && closest.similarity >= 0.92 ? 'similar_post' : closest && closest.similarity >= 0.84 ? 'medium_post' : 'post',
      doc.id,
    ).catch(() => {})
  }
  if (game) {
    await createGameContest(doc.id, authorId, game.type, now).catch((e) =>
      console.error('[game] create contest failed', e),
    )
  }

  scheduleCareerRefresh(authorId)

  const [hydrated] = await hydratePosts([doc], authorId)
  return hydrated!
}

/** 转发：生成一条引用原帖的新博客 */
export async function createRepost(postId: string, userId: string, comment = ''): Promise<ClientPost> {
  const { posts } = await collections()
  const source = await loadVisiblePost(postId, userId)
  const rootId = source.repostOf ?? source.id
  const root = rootId === source.id ? source : await loadVisiblePost(rootId, userId)
  if (source.visibility !== 'public' || root.visibility !== 'public') fail(403, '仅可转发公开博客')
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
  recordPublishEarning(doc)
  void recordCareerEvent(userId, 'post', doc.id).catch(() => {})
  scheduleCareerRefresh(userId)
  const [hydrated] = await hydratePosts([doc], userId)
  if (!hydrated) fail(500, '转发失败')
  return hydrated
}

export { deletePost } from './remove'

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
  const format: PostDoc['format'] = input.format === 'markdown' || input.format === 'html' ? input.format : input.format === 'text' ? 'text' : doc.format ?? 'text'
  const images = input.images === undefined
    ? doc.images
    : await filterOwnedUploadUrls(userId, [...new Set(input.images.map(String))].slice(0, 9), ['post'])
  const visibility = input.visibility === 'friends' || input.visibility === 'public' ? input.visibility : doc.visibility
  const updatedAt = new Date().toISOString()
  const linkCards = visibility === 'public' ? cleanLinkCards(await buildLinkCards(body).catch(() => [])) : []
  const bodyChanged = body !== doc.body
  const $set: Record<string, unknown> = { body, format, images, visibility, linkCards, updatedAt }
  const changed = bodyChanged || visibility !== doc.visibility
  if (changed && !doc.repostOf && (!doc.kind || doc.kind === 'blog')) {
    const hits = visibility === 'public' ? await rankPostIndustries({
      body, title: doc.title, tags: doc.tags.map(t => t.tag),
    }, { purpose: 'post_industry_vector_edit', meta: { userId, postId } }) : []
    $set.industryScores = hits ?? []
    $set.industryIds = hits?.map(h => h.id) ?? []
    $set.eventIndustryIds = []
    $set.industryWork = industryWork(true, hits === null ? 'unavailable' : false)
    if (visibility === 'public') $set.publicRevisionAt = new Date().toISOString()
  }
  $set.contentHash = createHash('sha256').update([body, [...images].sort().join(','), doc.video?.url ?? ''].join('|')).digest('hex')
  const updated = await posts.findOneAndUpdate(
    { id: postId, updatedAt: doc.updatedAt, deletedAt: { $exists: false } },
    { $set }, { returnDocument: 'after' },
  )
  if (!updated) fail(409, '博客已更新，请刷新后重试')
  schedulePostEmbedding(updated)
  if (changed && updated.industryWork) {
    const review = scheduleIndustryWork(updated)
    if (visibility !== 'public') await review
  }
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
