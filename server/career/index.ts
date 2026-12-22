import { randomUUID } from 'node:crypto'
import type { Collection } from 'mongodb'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { resolvePeople } from '@server/network/people'
import { getUserCard, getUserCardsByIds, type UserCardDoc } from '@server/profile/cardRepository'
import {
  INDUSTRIES,
  INDUSTRY_MODEL_VERSION,
  industryAdoptionLagMonths,
  industryBaselineMonths,
  industriesPeerScope,
  industryPath,
  industrySubtreeIds,
  isIndustryId,
  isLeafIndustry,
  replacementForIndustry,
} from '@/data/industryTaxonomy'
import { classifyIndustry } from '@server/industry/classify'
import { cardIndustryText } from '@/lib/cardIndustryText'
import { bioFirstLine } from '@/lib/bioDisplay'
import { industryEventShift, industryEventShifts, starDividendsFor } from '@server/industry/events'
import { postEarningsBreakdown } from '@server/influence/ledger'
import type { CareerActivity, CareerView, IndustryOverview, IndustryOverviewUser, InfluenceBreakdown } from '@/types/career'
import { redeemedGifts } from '@server/pet/cdk'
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

/** 博客有了新收益后刷新作者和 Star Owner 的影响力快照；短时间内的多次互动合并成一次计算 */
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
    qualityPosts: 0, peerLikes: 0, peerComments: 0, endorsements: 0,
  }
  if (!mongoEnabled()) return empty
  const { db, events } = await careerCollections()
  const rows = await events
    .find({ userId })
    .project<{ type: CareerEventType; weight?: number }>({ type: 1, weight: 1 })
    .toArray()
  const activity = { ...empty }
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
    const ids = post.industryIds ?? []
    return ids.some((id) => industriesPeerScope(id, industryId))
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
    if (!card) return false
    if (!industryId) return true
    return Boolean(card.industryId) && industriesPeerScope(card.industryId!, industryId)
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
  if (card.bio?.trim()) score += 0.45
  if (card.location?.trim()) score += 0.15
  if (card.image?.trim()) score += 0.1
  if (card.displayName?.trim()) score += 0.1
  if (bioFirstLine(card.bio).length >= 24) score += 0.2
  return Math.min(1, score)
}

/** 信息流作者 tag 用：不查活动、不写排名，快速估算月数 */
export function estimateCareerMonths(card: UserCardDoc): number {
  const industryId = isIndustryId(card.industryId) ? card.industryId : 'other'
  const replacementPct = replacementForIndustry(industryId, bioFirstLine(card.bio))
  const score = Math.round(clamp(baseScore(replacementPct) + completeness(card) * PROFILE_SCORE_WEIGHT, 100, 980))
  return Math.min(120, monthsFromScore(score) + industryAdoptionLagMonths(industryId))
}

const EMPTY_POST_ACTIONS = { publish: 0, read: 0, like: 0, share: 0, comment: 0 }

/** 行业影响力 = 博客收益 + 首发分红 + 任务积分 + 兑换奖励 */
async function influenceFor(userId: string): Promise<InfluenceBreakdown> {
  if (!mongoEnabled()) return { posts: 0, postActions: { ...EMPTY_POST_ACTIONS }, stars: 0, tasks: 0 }
  const [earnings, stars, tasks, gifts] = await Promise.all([
    getDb().then((db) => postEarningsBreakdown(db, userId)),
    starDividendsFor(userId),
    taskPointsFor(userId),
    getDb().then((db) => redeemedGifts(db, userId)),
  ])
  // 背书是旧标签认证流程遗留分，仍计入博客收益合计，但不单独展示
  const postActions = {
    publish: earnings.publish,
    read: earnings.read,
    like: earnings.like,
    share: earnings.share,
    comment: earnings.comment,
  }
  const codes = gifts.reduce((n, g) => n + g.influence, 0)
  return { posts: earnings.total, postActions, stars, tasks, ...(codes ? { codes } : {}) }
}

/** 个人主页等公开展示用的影响力明细 */
export async function publicInfluenceFor(userId: string): Promise<InfluenceBreakdown & { authority: number }> {
  const influence = await influenceFor(userId)
  return { ...influence, authority: influence.posts + influence.stars + influence.tasks + (influence.codes ?? 0) }
}

/** 续航分：行业基准 + 原创与同行认可 + 资料完整度，参与行为只做少量修正 */
function runwayScore(card: UserCardDoc, activity: CareerActivity, influence: InfluenceBreakdown, replacementPct: number): number {
  const qualityBoost = Math.min(
    140,
    activity.qualityPosts * 18 + activity.peerLikes * 1.2 + activity.peerComments * 4 + activity.endorsements * 6,
  )
  const learningBoost = Math.min(8, activity.engagement * 0.1)
  const activityBoost = qualityBoost + learningBoost + Math.min(60, influence.stars * 0.5)
  const profileBoost = completeness(card) * PROFILE_SCORE_WEIGHT
  return Math.round(clamp(baseScore(replacementPct) + activityBoost + profileBoost, 100, 980))
}

type CareerSnapshot = {
  activity: CareerActivity
  influence: InfluenceBreakdown
  replacementPct: number
  score: number
  authority: number
  months: number
}

async function computeSnapshot(card: UserCardDoc, industryId: string): Promise<CareerSnapshot> {
  const replacementPct = replacementForIndustry(industryId, bioFirstLine(card.bio))
  const [activity, influence, eventShift] = await Promise.all([
    activityFor(card.userId, industryId),
    influenceFor(card.userId),
    industryEventShift(industryId).catch(() => 0),
  ])
  const score = runwayScore(card, activity, influence, replacementPct)
  return {
    activity,
    influence,
    replacementPct,
    score,
    authority: influence.posts + influence.stars + influence.tasks + (influence.codes ?? 0),
    months: clamp(monthsFromScore(score) + industryAdoptionLagMonths(industryId) + eventShift, 1, 120),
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
async function refreshStaleScores(scores: Collection<CareerScoreDoc>, industryIds: string[]): Promise<void> {
  const scope = industryIds.length ? industryIds : []
  if (!scope.length) return
  const stale = await scores
    .find({ industryId: { $in: scope }, version: { $ne: AUTHORITY_VERSION } })
    .project<{ userId: string; industryId: string }>({ userId: 1, industryId: 1 })
    .limit(40)
    .toArray()
  if (!stale.length) return
  const cards = await getUserCardsByIds(stale.map((row) => row.userId))
  await Promise.all(
    stale.map(async (row) => {
      const card = cards.get(row.userId)
      if (!card) {
        await scores.deleteOne({ userId: row.userId })
        return
      }
      // 快照跟随名片当前行业，避免改行后仍占旧行业榜
      const industryId = isIndustryId(card.industryId) ? card.industryId : row.industryId
      await writeSnapshot(scores, row.userId, industryId, await computeSnapshot(card, industryId))
    }),
  )
}

// 概览有定时刷新。服务故障时按用户和名片版本短暂退避，避免每次轮询都调用模型。
const classificationFailures = new Map<string, { updatedAt: string; until: number }>()
async function resolveIndustry(card: UserCardDoc): Promise<{ id: string; confidence: number }> {
  if (
    isIndustryId(card.industryId) &&
    isLeafIndustry(card.industryId) &&
    card.industrySource === 'manual'
  ) {
    return { id: card.industryId, confidence: card.industryConfidence ?? 1 }
  }
  if (
    isIndustryId(card.industryId) &&
    isLeafIndustry(card.industryId) &&
    card.industryReason && card.industryReason !== '语义判断不可用' &&
    card.industryVersion === INDUSTRY_MODEL_VERSION
  ) {
    return { id: card.industryId, confidence: card.industryConfidence ?? 0.8 }
  }
  const lastFailure = classificationFailures.get(card.userId)
  const fallback = { id: isIndustryId(card.industryId) ? card.industryId : 'other', confidence: card.industryConfidence ?? 0.2 }
  if (lastFailure && lastFailure.updatedAt === card.updatedAt && lastFailure.until > Date.now()) return fallback
  const classified = await classifyIndustry(cardIndustryText(card)).catch(() => ({
    id: 'other' as const,
    confidence: 0.2,
    reason: '语义判断不可用',
  }))
  if (classified.reason === '语义判断不可用') {
    if (classificationFailures.size >= 2000) classificationFailures.delete(classificationFailures.keys().next().value!)
    classificationFailures.set(card.userId, { updatedAt: card.updatedAt, until: Date.now() + 120_000 })
    return fallback
  }
  classificationFailures.delete(card.userId)
  // 首次访问时把模型判断写回名片，后续不再重复调用
  if (mongoEnabled()) {
    await getDb()
      .then((db) =>
        db.collection('user_cards').updateOne(
          { userId: card.userId, industrySource: { $ne: 'manual' }, updatedAt: card.updatedAt },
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

function baselineMonths(industryId: string): number {
  return industryBaselineMonths(industryId)
}

export async function careerForCard(card: UserCardDoc): Promise<CareerView> {
  const industry = await resolveIndustry(card)
  const snap = await computeSnapshot(card, industry.id)
  const { months } = snap
  const spread = Math.max(2, Math.round(months * 0.12))
  const viewBase: CareerView = {
    displayName: card.displayName,
    image: card.image,
    role: bioFirstLine(card.bio),
    industryId: industry.id,
    industryPath: industryPath(industry.id),
    replacementPct: snap.replacementPct,
    score: snap.score,
    authority: snap.authority,
    influence: snap.influence,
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
  const mine = card && isIndustryId(card.industryId) ? card.industryId : ''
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
      months: clamp(baselineMonths(node.id) + (shifts.get(node.id) ?? 0), 1, 120),
      isMine: node.id === mine,
    }
  })
  rows.sort((a, b) => b.months - a.months || a.name.localeCompare(b.name, 'zh'))
  return rows.map((row, index) => ({ ...row, rank: index + 1 }))
}


/** 与主页同一口径：实时汇总博客收益 + Star 分红 + 任务积分 */
async function liveAuthorities(userIds: string[]): Promise<Map<string, number>> {
  const ids = [...new Set(userIds.filter(Boolean))]
  const out = new Map<string, number>()
  const chunk = 12
  for (let i = 0; i < ids.length; i += chunk) {
    const batch = ids.slice(i, i + chunk)
    await Promise.all(
      batch.map(async (id) => {
        try {
          out.set(id, (await publicInfluenceFor(id)).authority)
        } catch {
          out.set(id, 0)
        }
      }),
    )
  }
  return out
}

/** 本行业 feed 置顶卡：行业健康度 + 已测算用户排名 */
export async function industryOverview(
  viewerId: string | null,
  requestedIndustryId?: string | null,
): Promise<IndustryOverview | null> {
  if (!mongoEnabled()) return null
  const card = viewerId ? await getUserCard(viewerId) : null
  const viewerIndustry = card && isIndustryId(card.industryId) ? card.industryId : null
  let industryId = isIndustryId(requestedIndustryId) ? requestedIndustryId : viewerIndustry
  if (
    !isIndustryId(requestedIndustryId) &&
    card &&
    card.industrySource !== 'manual' &&
    (card.industryVersion !== INDUSTRY_MODEL_VERSION || card.industryReason === '语义判断不可用')
  ) {
    industryId = (await careerForCard(card)).industryId
  }
  if (!industryId) return null
  const node = INDUSTRIES.find((item) => item.id === industryId)
  if (!node) return null
  const replacementPct = replacementForIndustry(industryId)
  const baseline = baselineMonths(industryId)
  const months = clamp(baseline + (await industryEventShift(industryId).catch(() => 0)), 1, 120)
  const { scores } = await careerCollections()
  // 父行业影响力榜与人数统计包含子孙行业体检用户
  const scope = industrySubtreeIds(industryId)
  const scopeSet = new Set(scope)
  await refreshStaleScores(scores, scope).catch(() => {})
  const rows = await scores.find({ industryId: { $in: scope } }).limit(500).toArray()
  const cards = await getUserCardsByIds(rows.map((row) => row.userId))
  // 以名片当前行业为准；改行后仍挂在旧 industryId 上的脏快照会污染榜单
  const eligible = rows.filter((row) => {
    const card = cards.get(row.userId)
    return Boolean(card && isIndustryId(card.industryId) && scopeSet.has(card.industryId))
  })
  const misplaced = rows.filter((row) => !eligible.includes(row))
  if (misplaced.length) {
    void Promise.all(
      misplaced.map(async (row) => {
        const card = cards.get(row.userId)
        if (!card || !isIndustryId(card.industryId)) {
          await scores.deleteOne({ userId: row.userId })
          return
        }
        if (card.industryId !== row.industryId) {
          await writeSnapshot(scores, row.userId, card.industryId, await computeSnapshot(card, card.industryId))
        }
      }),
    ).catch(() => {})
  }
  const authorities = await liveAuthorities(eligible.map((row) => row.userId))
  const ranked = eligible
    .map((row) => ({
      ...row,
      industryId: cards.get(row.userId)!.industryId!,
      authority: authorities.get(row.userId) ?? row.authority ?? 0,
    }))
    .sort((a, b) => b.authority - a.authority || b.score - a.score || b.updatedAt.localeCompare(a.updatedAt))

  // 把实时影响力写回快照，避免榜单长期落后主页
  const now = new Date().toISOString()
  void Promise.all(
    ranked.map((row) =>
      scores.updateOne(
        { userId: row.userId },
        { $set: { industryId: row.industryId, authority: row.authority, updatedAt: now } },
      ),
    ),
  ).catch(() => {})

  const topRows = ranked.slice(0, 5)
  const people = await resolvePeople(topRows.map((row) => row.userId))
  const topUsers: IndustryOverviewUser[] = topRows
    .map((row, index) => {
      const person = people.get(row.userId)
      if (!person) return null
      return {
        id: row.userId,
        name: person.name,
        image: person.image,
        role: bioFirstLine(person.bio),
        bio: person.bio,
        score: row.score,
        authority: row.authority,
        rank: index + 1,
        isViewer: row.userId === viewerId,
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)

  const viewerRow = viewerId ? ranked.find((row) => row.userId === viewerId) ?? null : null
  const viewerRank = viewerRow ? ranked.findIndex((row) => row.userId === viewerId) + 1 : null

  return {
    industryId,
    industryName: node.name,
    industryPath: industryPath(industryId),
    replacementPct,
    months,
    baselineMonths: baseline,
    userCount: ranked.length,
    topUsers,
    viewerRank,
    viewerScore: viewerRow?.score ?? null,
    viewerAuthority: viewerRow?.authority ?? null,
    viewerMonths: viewerRow?.months ?? null,
  }
}
