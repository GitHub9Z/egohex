import { randomUUID } from 'node:crypto'
import type { Collection } from 'mongodb'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { resolvePeople } from '@server/network/people'
import { getUserCard, getUserCardsByIds, type UserCardDoc } from '@server/profile/cardRepository'
import { INDUSTRIES, INDUSTRY_MODEL_VERSION, inferIndustry, industryPath, isIndustryId, replacementForIndustry } from '@/data/industryTaxonomy'
import { TAG_CATEGORIES } from '@/data/presetTags'
import { tagMetaKey } from '@/types/tagMeta'
import { classifyIndustry } from '@server/industry/classify'
import { industryEventShift, industryEventShifts, witnessInfluenceFor } from '@server/industry/events'
import type { CareerActivity, CareerView, IndustryOverview, IndustryOverviewUser } from '@/types/career'
import { taskPointsFor } from './tasks'
import { AUTHORITY_VERSION, readAuthorityRank, type CareerScoreDoc } from './ranking'

export type CareerEventType = 'read' | 'like' | 'comment' | 'share' | 'invite' | 'post' | 'similar_post' | 'medium_post'
type CareerEventDoc = {
  id: string
  userId: string
  type: CareerEventType
  postId: string
  dayKey: string
  weight: number
  createdAt: string
}

/** 行业暴露度对续航的权重；比旧版更大，让细分行业之间拉开差距 */
const INDUSTRY_SCORE_WEIGHT = 9.4
const BASE_SCORE = 280
const PROFILE_SCORE_WEIGHT = 80

function baseScore(replacementPct: number): number {
  return BASE_SCORE + (100 - replacementPct) * INDUSTRY_SCORE_WEIGHT
}

function monthsFromScore(score: number): number {
  return Math.round(clamp(6 + Math.pow(clamp(score, 100, 980) / 1000, 1.58) * 100, 3, 120))
}

/**
 * AI 暴露度和落地时间不是一回事：银行、医疗、政府等行业即使任务可被 AI 处理，
 * 也要经过监管、合规和信任成本。这里只增加落地滞后，不修改 AIOE 暴露率。
 */
const ADOPTION_LAG_MONTHS: Record<string, number> = {
  banking: 48,
  finance: 42,
  securities: 42,
  insurance: 36,
  fintech: 30,
  healthcare: 36,
  hospital: 36,
  pharma: 30,
  'medical-device': 30,
  government: 54,
  'civil-service': 54,
  'public-security-justice': 54,
  'social-security': 54,
  community: 54,
  clinic: 36,
  'public-health': 36,
  'social-work': 30,
  'vc-pe': 42,
  legal: 36,
  education: 30,
  preschool: 30,
}

function adoptionLagMonths(industryId?: string): number {
  return industryId ? ADOPTION_LAG_MONTHS[industryId] ?? 0 : 0
}

function dayKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

async function careerCollections() {
  const db = await getDb()
  return {
    db,
    events: db.collection<CareerEventDoc>('career_events'),
    scores: db.collection<CareerScoreDoc>('career_scores'),
  }
}

const EVENT_WEIGHT: Record<CareerEventType, number> = {
  read: 1,
  like: 2,
  comment: 3,
  share: 2,
  invite: 4,
  post: 4,
  medium_post: 2,
  similar_post: 2,
}

/** 同一用户对同一内容的同类行为只记一次，跨天重复阅读/点赞不重复计入 */
export async function recordCareerEvent(userId: string, type: CareerEventType, postId: string): Promise<void> {
  if (!mongoEnabled() || !userId || !postId) return
  const { events } = await careerCollections()
  if (await events.findOne({ userId, type, postId }, { projection: { _id: 1 } })) return
  try {
    await events.insertOne({
      id: randomUUID(),
      userId,
      type,
      postId,
      dayKey: dayKey(),
      weight: EVENT_WEIGHT[type],
      createdAt: new Date().toISOString(),
    })
  } catch (e) {
    if ((e as { code?: number }).code !== 11000) throw e
  }
}

const pendingRefresh = new Map<string, ReturnType<typeof setTimeout>>()

/** 作者的内容被点赞/评论/背书后刷新其影响力快照；短时间内的多次互动合并成一次计算 */
export function scheduleCareerRefresh(userId: string): void {
  if (!mongoEnabled() || !userId || pendingRefresh.has(userId)) return
  pendingRefresh.set(
    userId,
    setTimeout(() => {
      pendingRefresh.delete(userId)
      void refreshCareerScore(userId).catch(() => {})
    }, 3000),
  )
}

/** 只刷新已体检用户，沿用快照里的行业，不触发行业重新判断 */
async function refreshCareerScore(userId: string): Promise<void> {
  const { scores } = await careerCollections()
  const row = await scores.findOne({ userId })
  if (!row || !isIndustryId(row.industryId)) return
  const card = await getUserCard(userId)
  if (!card) return
  await writeSnapshot(scores, userId, row.industryId, await computeSnapshot(card, row.industryId))
}

async function activityFor(userId: string, industryId = ''): Promise<CareerActivity> {
  const empty: CareerActivity = {
    reads: 0, likes: 0, comments: 0, shares: 0, invites: 0, engagement: 0,
    posts: 0, similarPosts: 0, mediumPosts: 0,
    qualityPosts: 0, peerLikes: 0, peerComments: 0, endorsements: 0, witnessInfluence: 0,
  }
  if (!mongoEnabled()) return empty
  const { db, events } = await careerCollections()
  const rows = await events
    .find({ userId })
    .project<{ type: CareerEventType; weight?: number }>({ type: 1, weight: 1 })
    .toArray()
  const activity = { ...empty }
  activity.witnessInfluence = await witnessInfluenceFor(userId)
  for (const row of rows) {
    const weight = Number(row.weight) || EVENT_WEIGHT[row.type] || 1
    if (row.type === 'read') activity.reads += 1
    else if (row.type === 'like') activity.likes += 1
    else if (row.type === 'comment') activity.comments += 1
    else if (row.type === 'share') activity.shares += 1
    else if (row.type === 'invite') activity.invites += 1
    else if (row.type === 'post') activity.posts += 1
    else if (row.type === 'medium_post') activity.mediumPosts += 1
    else activity.similarPosts += 1
    if (row.type === 'read' || row.type === 'like' || row.type === 'comment' || row.type === 'share' || row.type === 'invite') {
      activity.engagement += weight
    }
  }

  type ActivityPost = {
    id: string
    body: string
    title?: string
    images?: string[]
    video?: unknown
    kind?: string
    repostOf?: string
    automation?: unknown
    industryIds?: string[]
  }
  const own = await db
    .collection<ActivityPost>('posts')
    .find({ authorId: userId, deletedAt: { $exists: false } })
    .project<ActivityPost>({ id: 1, body: 1, title: 1, images: 1, video: 1, kind: 1, repostOf: 1, automation: 1, industryIds: 1 })
    .toArray()
  const quality = own.filter((post) => {
    if (post.kind === 'game' || post.kind === 'find_people' || post.repostOf || post.automation) return false
    const textLength = (post.title ?? '').length + post.body.trim().length
    if (textLength < 180 && !(post.images?.length) && !post.video) return false
    if (!industryId) return true
    const ids = post.industryIds?.length
      ? post.industryIds
      : [inferIndustry({ bio: post.body.slice(0, 1500) }).id]
    return ids.includes(industryId)
  })
  activity.qualityPosts = quality.length
  if (!quality.length) return activity

  const postIds = quality.map((post) => post.id)
  const [likeRows, commentRows, endorseRows] = await Promise.all([
    db.collection<{ postId: string; userId: string }>('post_likes').find({ postId: { $in: postIds } }).toArray(),
    db.collection<{ postId: string; authorId: string }>('post_comments').find({ postId: { $in: postIds }, deletedAt: { $exists: false } }).toArray(),
    db.collection<{ postId: string; userId: string }>('post_endorsements').find({ postId: { $in: postIds } }).toArray(),
  ])
  const peerIds = [...new Set([
    ...likeRows.map((row) => row.userId),
    ...commentRows.map((row) => row.authorId),
    ...endorseRows.map((row) => row.userId),
  ])].filter((id) => id !== userId)
  const cards = await getUserCardsByIds(peerIds)
  const isPeer = (id: string) => {
    if (id === userId) return false
    const card = cards.get(id)
    return Boolean(card) && (!industryId || card!.industryId === industryId)
  }
  // 点赞/背书按人去重，评论按「人 + 博客」去重，避免同一人反复互动刷分
  activity.peerLikes = new Set(likeRows.map((row) => row.userId).filter(isPeer)).size
  activity.peerComments = new Set(
    commentRows.filter((row) => isPeer(row.authorId)).map((row) => `${row.authorId}:${row.postId}`),
  ).size
  activity.endorsements = new Set(endorseRows.map((row) => row.userId).filter(isPeer)).size
  return activity
}

function completeness(card: UserCardDoc): number {
  let score = 0
  if (card.role) score += 0.15
  if (card.bio) score += 0.2
  if (card.tagGroups && Object.values(card.tagGroups).some((list) => list?.length)) score += 0.25
  if (card.scene) score += 0.1
  if (card.location) score += 0.1
  if (card.experiences?.length) score += 0.2
  return Math.min(1, score)
}

/** 信息流作者 tag 用：不查活动、不写排名，快速估算月数 */
export function estimateCareerMonths(card: UserCardDoc): number {
  const industry = keywordIndustry(card)
  const replacementPct = replacementForIndustry(industry.id, card.role)
  const score = Math.round(clamp(baseScore(replacementPct) + completeness(card) * PROFILE_SCORE_WEIGHT, 100, 980))
  return Math.min(120, monthsFromScore(score) + adoptionLagMonths(industry.id))
}

/** 有上限的累计：越接近上限增长越慢，避免某一项刷满 */
function saturate(raw: number, max: number, scale: number): number {
  return max * (1 - Math.exp(-Math.max(0, raw) / scale))
}

/**
 * 行业影响力 0-100：
 * 资料完整度 ≤15、认证标签（最高 3 项）≤15 只是门槛；同行认可 ≤50 是主体；
 * 行业见证 ≤10、任务积分 ≤10 是长期补充。自己阅读/点赞不加影响力。
 */
function authorityFor(card: UserCardDoc, activity: CareerActivity, taskPoints = 0): number {
  const current = new Set(
    TAG_CATEGORIES.flatMap((cat) => (card.tagGroups?.[cat] ?? []).map((tag) => tagMetaKey(cat, tag))),
  )
  const levels = Object.entries(card.tagMeta ?? {})
    .filter(([key]) => current.has(key))
    .map(([, meta]) => Number(meta?.level) || 1)
    .sort((a, b) => b - a)
    .slice(0, 3)
  const tagPoints = Math.min(15, levels.reduce((sum, level) => sum + (level - 1), 0) * 1.25)
  const recognition = saturate(
    Math.min(10, activity.qualityPosts * 2) + activity.peerLikes + activity.peerComments * 1.5 + activity.endorsements * 3,
    50,
    40,
  )
  const witness = Math.min(10, activity.witnessInfluence * 0.25)
  const tasks = saturate(taskPoints, 10, 200)
  return Math.round(clamp(completeness(card) * 15 + tagPoints + recognition + witness + tasks, 0, 100))
}

/** 续航分：行业基准 + 原创与同行认可 + 资料完整度，参与行为只做少量修正 */
function runwayScore(card: UserCardDoc, activity: CareerActivity, replacementPct: number): number {
  const qualityBoost = Math.min(
    140,
    activity.qualityPosts * 18 + activity.peerLikes * 1.2 + activity.peerComments * 4 + activity.endorsements * 6,
  )
  const learningBoost = Math.min(8, activity.engagement * 0.1)
  const activityBoost = qualityBoost + learningBoost + Math.min(60, activity.witnessInfluence * 1.5)
  const profileBoost = completeness(card) * PROFILE_SCORE_WEIGHT
  return Math.round(clamp(baseScore(replacementPct) + activityBoost + profileBoost, 100, 980))
}

type CareerSnapshot = {
  activity: CareerActivity
  replacementPct: number
  score: number
  authority: number
  months: number
}

async function computeSnapshot(card: UserCardDoc, industryId: string): Promise<CareerSnapshot> {
  const replacementPct = replacementForIndustry(industryId, card.role)
  const [activity, taskPoints, eventShift] = await Promise.all([
    activityFor(card.userId, industryId),
    taskPointsFor(card.userId),
    industryEventShift(industryId).catch(() => 0),
  ])
  const score = runwayScore(card, activity, replacementPct)
  return {
    activity,
    replacementPct,
    score,
    authority: authorityFor(card, activity, taskPoints),
    months: clamp(monthsFromScore(score) + adoptionLagMonths(industryId) + eventShift, 1, 120),
  }
}

async function writeSnapshot(
  scores: Collection<CareerScoreDoc>,
  userId: string,
  industryId: string,
  snap: CareerSnapshot,
  updatedAt = new Date().toISOString(),
): Promise<void> {
  await scores.updateOne(
    { userId },
    {
      $set: {
        userId,
        industryId,
        score: snap.score,
        authority: snap.authority,
        replacementPct: snap.replacementPct,
        months: snap.months,
        version: AUTHORITY_VERSION,
        updatedAt,
      },
    },
    { upsert: true },
  )
}

/** 公式升级后，旧快照在榜单读取时按新公式重算，避免新旧分数混排 */
async function refreshStaleScores(scores: Collection<CareerScoreDoc>, industryId: string): Promise<void> {
  const stale = await scores
    .find({ industryId, version: { $ne: AUTHORITY_VERSION } })
    .project<{ userId: string }>({ userId: 1 })
    .limit(40)
    .toArray()
  if (!stale.length) return
  const cards = await getUserCardsByIds(stale.map((row) => row.userId))
  await Promise.all(
    stale.map(async ({ userId }) => {
      const card = cards.get(userId)
      if (!card) {
        await scores.deleteOne({ userId })
        return
      }
      await writeSnapshot(scores, userId, industryId, await computeSnapshot(card, industryId))
    }),
  )
}

function keywordIndustry(card: UserCardDoc): { id: string; confidence: number; reason: string } {
  const inferred = inferIndustry({
    role: card.role,
    bio: card.bio,
    scene: card.scene,
    tags: Object.values(card.tagGroups ?? {}).flat(),
  })
  return { id: inferred.id, confidence: inferred.confidence, reason: '关键词匹配' }
}

async function resolveIndustry(card: UserCardDoc): Promise<{ id: string; confidence: number }> {
  if (isIndustryId(card.industryId) && card.industrySource === 'manual') {
    return { id: card.industryId, confidence: card.industryConfidence ?? 1 }
  }
  if (isIndustryId(card.industryId) && card.industryReason && card.industryVersion === INDUSTRY_MODEL_VERSION) {
    return { id: card.industryId, confidence: card.industryConfidence ?? 0.8 }
  }
  const classified = await classifyIndustry({
    role: card.role,
    bio: card.bio,
    scene: card.scene,
    tags: Object.values(card.tagGroups ?? {}).flat(),
  }).catch(() => keywordIndustry(card))
  // 首次访问时把模型判断写回名片，后续不再重复调用
  if (mongoEnabled()) {
    await getDb()
      .then((db) =>
        db.collection('user_cards').updateOne(
          { userId: card.userId },
          {
            $set: {
              industryId: classified.id,
              industryConfidence: classified.confidence,
              industrySource: 'auto',
              industryReason: 'reason' in classified ? classified.reason : '语义匹配',
              industryVersion: INDUSTRY_MODEL_VERSION,
              updatedAt: new Date().toISOString(),
            },
          },
        ),
      )
      .catch(() => {})
  }
  return { id: classified.id, confidence: classified.confidence }
}

function baselineMonths(replacementPct: number, industryId?: string): number {
  return Math.min(120, monthsFromScore(baseScore(replacementPct)) + adoptionLagMonths(industryId))
}

export async function careerForCard(card: UserCardDoc): Promise<CareerView> {
  const industry = await resolveIndustry(card)
  const snap = await computeSnapshot(card, industry.id)
  const { months } = snap
  const spread = Math.max(2, Math.round(months * 0.12))
  const viewBase: CareerView = {
    displayName: card.displayName,
    image: card.image,
    role: card.role,
    industryId: industry.id,
    industryPath: industryPath(industry.id),
    replacementPct: snap.replacementPct,
    score: snap.score,
    authority: snap.authority,
    months,
    monthsMin: Math.max(1, months - spread),
    monthsMax: Math.min(120, months + spread),
    rank: 1,
    percentile: 100,
    sampleSize: 1,
    confidence: industry.confidence,
    activity: snap.activity,
    updatedAt: new Date().toISOString(),
  }

  if (!mongoEnabled()) return viewBase
  const { scores } = await careerCollections()
  await writeSnapshot(scores, card.userId, industry.id, snap, viewBase.updatedAt)
  const rank = await readAuthorityRank(scores, industry.id, snap.authority)
  return { ...viewBase, ...rank }
}

export async function careerForUser(userId: string): Promise<CareerView | null> {
  if (!mongoEnabled()) return null
  const card = await getUserCard(userId)
  if (!card) return null
  return careerForCard(card)
}

/** 用户主动修正行业时使用 */
export async function careerForIndustry(userId: string, industryId: string): Promise<CareerView | null> {
  if (!mongoEnabled() || !isIndustryId(industryId)) return null
  const card = await getUserCard(userId)
  if (!card) return null
  const next = { ...card, industryId, industryConfidence: 1 }
  return careerForCard(next)
}


export type IndustryRankingItem = {
  industryId: string
  parentId: string | null
  name: string
  path: string[]
  replacementPct: number
  /** 行业树中的原始顺序 */
  order: number
  /** 行业基准续航，不含个人活动 */
  months: number
  rank: number
  isMine: boolean
}

/** 全行业基准续航榜；只用于横向比较，不代表个人结果 */
export async function industryRanking(viewerId: string | null): Promise<IndustryRankingItem[]> {
  const card = viewerId && mongoEnabled() ? await getUserCard(viewerId) : null
  const mine = card
    ? card.industryId && isIndustryId(card.industryId)
      ? card.industryId
      : inferIndustry({
          role: card.role,
          bio: card.bio,
          scene: card.scene,
          tags: Object.values(card.tagGroups ?? {}).flat(),
        }).id
    : ''
  const shifts = await industryEventShifts().catch(() => new Map<string, number>())
  const rows = INDUSTRIES.map((node, order) => {
    const replacementPct = replacementForIndustry(node.id)
    return {
      industryId: node.id,
      parentId: node.parentId,
      order,
      name: node.name,
      path: industryPath(node.id),
      replacementPct,
      months: clamp(baselineMonths(replacementPct, node.id) + (shifts.get(node.id) ?? 0), 1, 120),
      isMine: node.id === mine,
    }
  })
  rows.sort((a, b) => b.months - a.months || a.name.localeCompare(b.name, 'zh'))
  return rows.map((row, index) => ({ ...row, rank: index + 1 }))
}


/** 本行业 feed 置顶卡：行业健康度 + 已测算用户排名 */
export async function industryOverview(
  viewerId: string | null,
  requestedIndustryId?: string | null,
): Promise<IndustryOverview | null> {
  if (!mongoEnabled()) return null
  const card = viewerId ? await getUserCard(viewerId) : null
  const viewerIndustry = card
    ? card.industryId && isIndustryId(card.industryId)
      ? card.industryId
      : inferIndustry({
          role: card.role,
          bio: card.bio,
          scene: card.scene,
          tags: Object.values(card.tagGroups ?? {}).flat(),
        }).id
    : null
  let industryId = isIndustryId(requestedIndustryId) ? requestedIndustryId : viewerIndustry
  if (
    !isIndustryId(requestedIndustryId) &&
    card &&
    card.industrySource !== 'manual' &&
    card.industryVersion !== INDUSTRY_MODEL_VERSION
  ) {
    industryId = (await careerForCard(card)).industryId
  }
  if (!industryId) return null
  const node = INDUSTRIES.find((item) => item.id === industryId)
  if (!node) return null
  const replacementPct = replacementForIndustry(industryId)
  const baseline = baselineMonths(replacementPct, industryId)
  const months = clamp(baseline + (await industryEventShift(industryId).catch(() => 0)), 1, 120)
  const { scores } = await careerCollections()
  await refreshStaleScores(scores, industryId).catch(() => {})
  const rows = await scores.find({ industryId }).sort({ authority: -1, score: -1, updatedAt: -1 }).limit(8).toArray()
  const people = await resolvePeople(rows.map((row) => row.userId))
  const topUsers: IndustryOverviewUser[] = rows
    .map((row, index) => {
      const person = people.get(row.userId)
      if (!person) return null
      return {
        id: row.userId,
        name: person.name,
        image: person.image,
        role: person.role,
        bio: person.bio,
        score: row.score,
        authority: row.authority ?? 0,
        rank: index + 1,
        isViewer: row.userId === viewerId,
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .slice(0, 5)
  const viewerRow = viewerId
    ? await scores.findOne({ userId: viewerId, industryId })
    : null
  let viewerRank: number | null = null
  if (viewerId && viewerRow) {
    const higher = await scores.countDocuments({ industryId, authority: { $gt: viewerRow.authority ?? 0 } })
    viewerRank = higher + 1
  }
  return {
    industryId,
    industryName: node.name,
    industryPath: industryPath(industryId),
    replacementPct,
    months,
    baselineMonths: baseline,
    userCount: await scores.countDocuments({ industryId }),
    topUsers,
    viewerRank,
    viewerScore: viewerRow?.score ?? null,
    viewerAuthority: viewerRow?.authority ?? null,
    viewerMonths: viewerRow?.months ?? null,
  }
}
