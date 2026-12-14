import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { resolvePeople } from '@server/network/people'
import { getUserCard, type UserCardDoc } from '@server/profile/cardRepository'
import { INDUSTRIES, INDUSTRY_MODEL_VERSION, inferIndustry, industryPath, isIndustryId, replacementForIndustry } from '@/data/industryTaxonomy'
import { classifyIndustry } from '@server/industry/classify'
import type { CareerActivity, CareerView, IndustryOverview, IndustryOverviewUser } from '@/types/career'
import { taskBonusFor } from './tasks'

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
type CareerScoreDoc = {
  userId: string
  industryId: string
  score: number
  authority: number
  replacementPct: number
  months: number
  updatedAt: string
}

const DAY_MS = 86_400_000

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
    ? await Promise.all([activityFor(userId), taskBonusFor(userId)])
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
  const [afterActivity, afterTaskBonus] = await Promise.all([activityFor(userId), taskBonusFor(userId)])
  return Math.max(0, authorityFor(card, afterActivity, afterTaskBonus) - before)
}

async function activityFor(userId: string): Promise<CareerActivity> {
  if (!mongoEnabled()) return { reads: 0, likes: 0, posts: 0, similarPosts: 0, mediumPosts: 0 }
  const { events } = await careerCollections()
  const since = new Date(Date.now() - 90 * DAY_MS).toISOString()
  const rows = await events
    .find({ userId, createdAt: { $gte: since } })
    .project<{ type: CareerEventType }>({ type: 1 })
    .toArray()
  const activity: CareerActivity = { reads: 0, likes: 0, posts: 0, similarPosts: 0, mediumPosts: 0 }
  for (const row of rows) {
    if (row.type === 'read') activity.reads += 1
    else if (row.type === 'like') activity.likes += 1
    else if (row.type === 'post') activity.posts += 1
    else if (row.type === 'medium_post') activity.mediumPosts += 1
    else if (row.type === 'comment' || row.type === 'share' || row.type === 'invite') activity.likes += 1
    else activity.similarPosts += 1
  }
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
  const base = (100 - replacementPct) * 6.2
  const score = Math.round(clamp(300 + base + completeness(card) * 100, 100, 980))
  return Math.round(clamp(6 + Math.pow(score / 1000, 1.55) * 96, 3, 120))
}

function authorityFor(card: UserCardDoc, activity: CareerActivity, taskBonus = 0): number {
  const levels = Object.values(card.tagMeta ?? {}).map((meta) => Number(meta?.level) || 1)
  const avgLevel = levels.length ? levels.reduce((sum, n) => sum + n, 0) / levels.length : 1
  const activityBoost = Math.min(28, activity.posts * 3 + activity.likes * 0.5 + activity.reads * 0.2)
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

function baselineMonths(replacementPct: number): number {
  const score = 300 + (100 - replacementPct) * 6.2
  return Math.round(clamp(6 + Math.pow(score / 1000, 1.55) * 96, 3, 120))
}

export async function careerForCard(card: UserCardDoc): Promise<CareerView> {
  const industry = await resolveIndustry(card)
  const replacementPct = replacementForIndustry(industry.id, card.role)
  const [activity, taskBonus] = await Promise.all([activityFor(card.userId), taskBonusFor(card.userId)])
  const activityBoost = Math.min(
    160,
    activity.posts * 10 + activity.mediumPosts * 5 + activity.likes * 1.5 + activity.reads * 0.5 + activity.similarPosts * 1.5,
  )
  const base = (100 - replacementPct) * 6.2
  const profileBoost = completeness(card) * 100
  const score = Math.round(clamp(300 + base + activityBoost + profileBoost, 100, 980))
  const authority = authorityFor(card, activity, taskBonus)
  const months = Math.round(clamp(6 + Math.pow(score / 1000, 1.55) * 96, 3, 120))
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
  const sameIndustry = await scores.find({ industryId: industry.id }).project<{ score: number }>({ score: 1 }).toArray()
  const higher = sameIndustry.filter((row) => row.score > score).length
  const total = Math.max(1, sameIndustry.length)
  return {
    ...viewBase,
    rank: higher + 1,
    percentile: Math.max(1, Math.round(((total - higher) / total) * 100)),
    sampleSize: total,
  }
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
  name: string
  path: string[]
  replacementPct: number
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
  const rows = INDUSTRIES.map((node) => {
    const replacementPct = replacementForIndustry(node.id)
    const score = 300 + (100 - replacementPct) * 6.2
    return {
      industryId: node.id,
      name: node.name,
      path: industryPath(node.id),
      replacementPct,
      months: Math.round(clamp(6 + Math.pow(score / 1000, 1.55) * 96, 3, 120)),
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
  const months = baselineMonths(replacementPct)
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
    userCount: await scores.countDocuments({ industryId }),
    topUsers,
    viewerRank,
    viewerScore: viewerRow?.score ?? null,
    viewerAuthority: viewerRow?.authority ?? null,
    viewerMonths: viewerRow?.months ?? null,
  }
}
