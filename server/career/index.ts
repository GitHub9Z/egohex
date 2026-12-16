import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { resolvePeople } from '@server/network/people'
import { getUserCard, getUserCardsByIds, type UserCardDoc } from '@server/profile/cardRepository'
import { INDUSTRIES, INDUSTRY_MODEL_VERSION, inferIndustry, industryPath, isIndustryId, replacementForIndustry } from '@/data/industryTaxonomy'
import { classifyIndustry } from '@server/industry/classify'
import { industryEventShift, industryEventShifts, witnessInfluenceFor } from '@server/industry/events'
import type { CareerActivity, CareerView, IndustryOverview, IndustryOverviewUser } from '@/types/career'
import { taskBonusFor } from './tasks'
import { readScoreRank, type CareerScoreDoc } from './ranking'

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

const DAY_MS = 86_400_000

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

async function refreshCareerScore(userId: string): Promise<void> {
  if (!mongoEnabled()) return
  const card = await getUserCard(userId)
  if (card) await careerForCard(card)
}

/** 点赞/发文/阅读只记录一次，避免刷新和取消点赞反复刷分 */
export async function recordCareerEvent(
  userId: string,
  type: CareerEventType,
  postId: string,
): Promise<number> {
  if (!mongoEnabled() || !userId || !postId) return 0
  const card = await getUserCard(userId)
  const [beforeActivity, beforeTaskBonus] = card
    ? await Promise.all([activityFor(userId, card?.industryId ?? ''), taskBonusFor(userId)])
    : [null, 0]
  const before = card && beforeActivity ? authorityFor(card, beforeActivity, beforeTaskBonus) : 0
  const weight = type === 'post' ? 4 : type === 'medium_post' ? 2 : type === 'similar_post' ? 2 : type === 'like' ? 2 : type === 'comment' ? 3 : 1
  const { events } = await careerCollections()
  try {
    await events.insertOne({
      id: randomUUID(),
      userId,
      type,
      postId,
      dayKey: dayKey(),
      weight,
      createdAt: new Date().toISOString(),
    })
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return 0
    throw e
  }
  // 事件写入后立即刷新影响力快照，避免榜单/资料页读到旧值
  if (card) void refreshCareerScore(userId).catch(() => {})
  if (!card) return 0
  const [afterActivity, afterTaskBonus] = await Promise.all([activityFor(userId, card?.industryId ?? ''), taskBonusFor(userId)])
  return Math.max(0, authorityFor(card, afterActivity, afterTaskBonus) - before)
}

async function activityFor(userId: string, industryId = ''): Promise<CareerActivity> {
  const empty: CareerActivity = {
    reads: 0, likes: 0, posts: 0, similarPosts: 0, mediumPosts: 0,
    qualityPosts: 0, peerLikes: 0, peerComments: 0, endorsements: 0, witnessInfluence: 0,
  }
  if (!mongoEnabled()) return empty
  const { db, events } = await careerCollections()
  const since = new Date(Date.now() - 90 * DAY_MS).toISOString()
  const rows = await events
    .find({ userId, createdAt: { $gte: since } })
    .project<{ type: CareerEventType }>({ type: 1 })
    .toArray()
  const activity = { ...empty }
  activity.witnessInfluence = await witnessInfluenceFor(userId)
  for (const row of rows) {
    if (row.type === 'read') activity.reads += 1
    else if (row.type === 'like') activity.likes += 1
    else if (row.type === 'post') activity.posts += 1
    else if (row.type === 'medium_post') activity.mediumPosts += 1
    else if (row.type === 'comment' || row.type === 'share' || row.type === 'invite') activity.likes += 1
    else activity.similarPosts += 1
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
    .find({ authorId: userId, deletedAt: { $exists: false }, createdAt: { $gte: since } })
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
  activity.peerLikes = new Set(likeRows.map((row) => row.userId).filter(isPeer)).size
  activity.peerComments = commentRows.filter((row) => isPeer(row.authorId)).length
  activity.endorsements = new Set(endorseRows.map((row) => row.userId).filter(isPeer)).size
  // peerLikes 已按用户去重，避免同一人反复点赞被重复计分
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

function authorityFor(card: UserCardDoc, activity: CareerActivity, taskBonus = 0): number {
  const levels = Object.values(card.tagMeta ?? {}).map((meta) => Number(meta?.level) || 1)
  const avgLevel = levels.length ? levels.reduce((sum, n) => sum + n, 0) / levels.length : 1
  const qualityBoost = Math.min(25, activity.qualityPosts * 3 + activity.peerLikes * 0.35 + activity.peerComments * 1.2 + activity.endorsements * 2)
  const learningBoost = Math.min(3, activity.reads * 0.03 + activity.likes * 0.05)
  const activityBoost = qualityBoost + learningBoost + Math.min(12, activity.witnessInfluence * 0.3)
  return Math.round(clamp(18 + completeness(card) * 28 + (avgLevel - 1) * 8 + activityBoost + Math.min(20, taskBonus), 0, 100))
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
  const replacementPct = replacementForIndustry(industry.id, card.role)
  const [activity, taskBonus, eventShift] = await Promise.all([
    activityFor(card.userId, industry.id),
    taskBonusFor(card.userId),
    industryEventShift(industry.id).catch(() => 0),
  ])
  const qualityBoost = Math.min(
    140,
    activity.qualityPosts * 18 + activity.peerLikes * 1.2 + activity.peerComments * 4 + activity.endorsements * 6,
  )
  // 阅读/点赞只作为少量学习修正，不能靠刷阅读量堆续航
  const learningBoost = Math.min(8, activity.reads * 0.1 + activity.likes * 0.2)
  const activityBoost = qualityBoost + learningBoost + Math.min(60, activity.witnessInfluence * 1.5)
  const profileBoost = completeness(card) * PROFILE_SCORE_WEIGHT
  const score = Math.round(clamp(baseScore(replacementPct) + activityBoost + profileBoost, 100, 980))
  const authority = authorityFor(card, activity, taskBonus)
  const months = clamp(monthsFromScore(score) + adoptionLagMonths(industry.id) + eventShift, 1, 120)
  const spread = Math.max(2, Math.round(months * 0.12))
  const viewBase: CareerView = {
    displayName: card.displayName,
    image: card.image,
    role: card.role,
    industryId: industry.id,
    industryPath: industryPath(industry.id),
    replacementPct,
    score,
    authority,
    months,
    monthsMin: Math.max(1, months - spread),
    monthsMax: Math.min(120, months + spread),
    rank: 1,
    percentile: 100,
    sampleSize: 1,
    confidence: industry.confidence,
    activity,
    updatedAt: new Date().toISOString(),
  }

  if (!mongoEnabled()) return viewBase
  const { scores } = await careerCollections()
  await scores.updateOne(
    { userId: card.userId },
    {
      $set: {
        userId: card.userId,
        industryId: industry.id,
        score,
        authority,
        replacementPct,
        months,
        updatedAt: viewBase.updatedAt,
      },
    },
    { upsert: true },
  )
  const rank = await readScoreRank(scores, industry.id, score)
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
