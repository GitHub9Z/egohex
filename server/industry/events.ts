import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { getUserCard, getUserCardsByIds } from '@server/profile/cardRepository'
import { chatJsonCompletion } from '@server/llm/chatJson'
import { resolveLlmConfig } from '@server/llm/config'
import { listPeerIds } from '@server/network/repository'
import { hiddenUserIds } from '@server/social/blocks'
import { hydratePosts } from '@server/social/posts/hydrate'
import { earningsByPost, starDividendOf } from '@server/influence/ledger'
import {
  INDUSTRIES,
  eventImpactForViewer,
  industriesRelated,
  industryIdPath,
  industryLabel,
  industryNode,
  industrySubtreeIds,
  isIndustryId,
} from '@/data/industryTaxonomy'
import { industryKeywordHit, resolveEventIndustry } from '@/lib/resolveEventIndustry'
export { resolveEventIndustry } from '@/lib/resolveEventIndustry'
import type {
  EventEvidence,
  EventPost,
  IndustryEvent,
  IndustryEventDetail,
  IndustryEventType,
  IndustryTrendPoint,
  MyStarItem,
  StarOwner,
} from '@/types/events'
import type { PostDoc } from '@/types/post'
import type { Db } from 'mongodb'

const EVENT_TYPES: IndustryEventType[] = ['policy', 'technology', 'product', 'capital', 'organization', 'regulation', 'market', 'other']

type Extracted = {
  isEvent?: boolean
  title?: string
  eventType?: string
  occurredAt?: string
  timePrecision?: string
  summary?: string
  entities?: string[]
  affectedRoles?: string[]
  evidenceQuote?: string
  lifespanImpactMonths?: number
  confidence?: number
  /** 该事件本身影响的行业，不是整篇博客的行业 */
  industryId?: string
}

/** 话题文档：starOwner* 是唯一 Star Owner；没有联合所有权 */
type EventDoc = Omit<IndustryEvent, 'topicInfluence'> & {
  starOwnerId?: string
  starOwnerName?: string
  starOwnerImage?: string
  /** industryId|eventDate|归一化标题，唯一索引保证并发发布时只产生一个 Star */
  dedupeKey?: string
  updatedAt: string
  deletedAt?: string
}

type EvidenceDoc = EventEvidence & { eventId: string }

/** 单个事件对行业寿命的影响上限（月）；产品发布类多数应为 0～±2 */
const EVENT_IMPACT_LIMIT = 3
/** 单行业寿命总修正软封顶（月） */
export const EVENT_SHIFT_LIMIT = 8
/** 子孙事件合计最多能动父行业多少个月（衰减后再封） */
const DESCENDANT_SHIFT_CAP = 3

function clampDescendantShift(months: number): number {
  return Math.max(-DESCENDANT_SHIFT_CAP, Math.min(DESCENDANT_SHIFT_CAP, months))
}

/** 软封顶：接近极限时增速变缓，避免一堆小事件线性堆到墙角 */
export function finalizeIndustryShift(ownMonths: number, descendantMonths: number): number {
  const total = ownMonths + clampDescendantShift(descendantMonths)
  if (!Number.isFinite(total) || total === 0) return 0
  return Math.round(EVENT_SHIFT_LIMIT * Math.tanh(total / EVENT_SHIFT_LIMIT))
}

function shanghaiDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

const SYSTEM = `你是 EgoHex 的行业事件提取器。判断一段博客是否描述了一个“已经发生的行业事件”，而不是纯观点、教程、广告或情绪表达。
一篇博客可能混杂多个行业话题：industryId 必须是【该条事件本身】最贴近的行业，不要沿用作者名片或整篇博文的笼统行业。
只输出 JSON：
{"isEvent":true|false,"title":"不超过30字的事件标题","eventType":"policy|technology|product|capital|organization|regulation|market|other","occurredAt":"YYYY-MM-DD 或 YYYY-MM 或 YYYY","timePrecision":"day|month|quarter|year|inferred","summary":"一句话说明发生了什么及影响","entities":["公司/机构/产品/政策名"],"affectedRoles":["可能受影响的岗位"],"evidenceQuote":"必须逐字引用博客中支持该事件的句子","lifespanImpactMonths":-4到4的整数,"confidence":0到1,"industryId":"候选列表里的行业 id"}
lifespanImpactMonths 表示该事件让 industryId 行业从业者“距离被 AI 大规模替代的时间”变化多少个月：加速替代为负，延缓为正。默认 0；普通产品发布/融资/活动多为 0 或 ±1；明确的自动化落地、大规模裁员转 AI 才用 -2～-3；全行业监管强制人工复核等才用 +2～+3。禁止把无关新闻或轻微产品更新写成大幅度寿命冲击。
没有明确事件时 isEvent=false。禁止编造事实，禁止引用博客中不存在的原文。禁止编造候选之外的 industryId。`

function industryCandidatesText(): string {
  return INDUSTRIES.map((node) => `${node.id} | ${industryIdPath(node.id).map((id) => industryNode(id)?.name ?? id).join(' / ')}`).join('\n')
}

function normalizeDate(raw: string | undefined, fallback: string): { date: string; precision: IndustryEvent['timePrecision'] } {
  const text = String(raw ?? '').trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text))) return { date: text, precision: 'day' }
  if (/^\d{4}-\d{2}$/.test(text)) return { date: `${text}-01`, precision: 'month' }
  if (/^Q[1-4]\s*\d{4}$/i.test(text)) {
    const q = Number(text[1])
    const year = text.slice(-4)
    const month = String((q - 1) * 3 + 1).padStart(2, '0')
    return { date: `${year}-${month}-01`, precision: 'quarter' }
  }
  if (/^\d{4}$/.test(text)) return { date: `${text}-01-01`, precision: 'year' }
  return { date: fallback.slice(0, 10), precision: 'inferred' }
}

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
}

function bigrams(text: string): Set<string> {
  const s = normalizeText(text)
  const out = new Set<string>()
  for (let i = 0; i + 2 <= s.length; i++) out.add(s.slice(i, i + 2))
  return out
}

function overlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0
  let hit = 0
  for (const x of a) if (b.has(x)) hit += 1
  return hit / Math.min(a.size, b.size)
}

function eventSimilarity(a: EventDoc, b: { title: string; summary: string; entities: string[]; eventType: IndustryEventType; eventDate: string }): number {
  const titleSim = overlap(bigrams(a.title), bigrams(b.title))
  const summarySim = overlap(bigrams(a.summary), bigrams(b.summary))
  const entitiesA = new Set(a.entities.map(normalizeText))
  const entitiesB = new Set(b.entities.map(normalizeText))
  const entitySim = overlap(entitiesA, entitiesB)
  const days = Math.abs(Date.parse(a.eventDate) - Date.parse(b.eventDate)) / 86_400_000
  const timeScore = Number.isFinite(days) ? Math.max(0, 1 - days / 90) : 0
  const typeScore = a.eventType === b.eventType ? 1 : 0
  const score = titleSim * 0.35 + summarySim * 0.2 + entitySim * 0.25 + timeScore * 0.1 + typeScore * 0.1
  // 标题高度重合时视为同一事件（LLM 换行业/换说法仍应合并）
  if (titleSim >= 0.72) return Math.max(score, 0.68)
  if (normalizeText(a.title) && normalizeText(a.title) === normalizeText(b.title)) return Math.max(score, 0.75)
  return score
}

/** 去重搜索范围：同一根行业子树，避免同事先挂到不同叶子而拆成多条 */
function dedupeCandidateScope(industryId: string): string[] {
  const root = industryIdPath(industryId)[0] ?? industryId
  return industrySubtreeIds(root)
}

export async function extractAndRecordEvent(post: PostDoc): Promise<string | null> {
  if (!mongoEnabled() || !post.body || post.body.length < 60) return null
  if (!post.industryIds?.length) return null
  if (!resolveLlmConfig().apiKey) return null
  const card = await getUserCard(post.authorId)
  // Star 归首发者，后续共建证不抢 Star

  const parsed = await chatJsonCompletion<Extracted>(
    SYSTEM,
    `发布日期：${post.createdAt.slice(0, 10)}\n标题：${post.title ?? ''}\n正文：\n${post.body.slice(0, 4000)}\n\n候选行业：\n${industryCandidatesText()}`,
    { temperature: 0.1, maxTokens: 800 },
  ).catch(() => null)
  if (!parsed?.isEvent || !parsed.title || !parsed.evidenceQuote) return null
  const confidence = Number(parsed.confidence ?? 0)
  if (confidence < 0.72) return null
  if (!normalizeText(post.body).includes(normalizeText(parsed.evidenceQuote))) return null

  const eventType: IndustryEventType = EVENT_TYPES.includes(parsed.eventType as IndustryEventType)
    ? (parsed.eventType as IndustryEventType)
    : 'other'
  const { date: eventDate, precision } = normalizeDate(parsed.occurredAt, post.createdAt)
  const summary = String(parsed.summary ?? parsed.title).trim().slice(0, 240)
  const entities = (Array.isArray(parsed.entities) ? parsed.entities : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 8)
  const affectedRoles = (Array.isArray(parsed.affectedRoles) ? parsed.affectedRoles : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 8)
  const title = String(parsed.title).trim().slice(0, 48)
  const industryId = resolveEventIndustry({
    llmIndustryId: parsed.industryId,
    title,
    summary,
    entities,
    postIndustryIds: post.industryIds,
  })
  if (!industryId || !isIndustryId(industryId)) return null
  const rawImpact = Math.round(Number(parsed.lifespanImpactMonths ?? 0))
  const impactMonths = Number.isFinite(rawImpact) ? Math.max(-EVENT_IMPACT_LIMIT, Math.min(EVENT_IMPACT_LIMIT, rawImpact)) : 0
  const db = await getDb()
  const events = db.collection<EventDoc>('industry_events')
  const evidenceCol = db.collection<EvidenceDoc>('event_evidence')
  const since = new Date(Date.parse(post.createdAt) - 180 * 86_400_000).toISOString()
  const candidates = await events
    .find({
      industryId: { $in: dedupeCandidateScope(industryId) },
      deletedAt: { $exists: false },
      createdAt: { $gte: since },
    })
    .limit(120)
    .toArray()
  const candidate = { title, summary, entities, eventType, eventDate }
  let best: EventDoc | null = null
  let bestScore = 0
  for (const row of candidates) {
    const score = eventSimilarity(row, candidate)
    if (score > bestScore) { bestScore = score; best = row }
  }

  const authorName = card?.displayName ?? 'EgoHex 用户'
  const authorImage = card?.image ?? ''
  const quote = parsed.evidenceQuote.slice(0, 500)
  const addCoEvidence = async (target: EventDoc): Promise<string> => {
    try {
      await evidenceCol.insertOne({
        eventId: target.id,
        postId: post.id,
        authorId: post.authorId,
        authorName,
        role: 'co',
        quote,
        createdAt: new Date().toISOString(),
      })
    } catch (e) {
      if ((e as { code?: number }).code === 11000) return target.id
      throw e
    }
    await events.updateOne(
      { id: target.id },
      { $inc: { evidenceCount: 1 }, $set: { updatedAt: new Date().toISOString(), confidence: Math.max(target.confidence, confidence) } },
    )
    return target.id
  }

  if (best && bestScore >= 0.55) return addCoEvidence(best)

  const eventId = randomUUID()
  const now = new Date().toISOString()
  const dedupeKey = `${industryId}|${eventDate}|${normalizeText(title)}`
  const first: EventDoc = {
    id: eventId,
    title,
    eventType,
    eventDate,
    timePrecision: precision,
    summary,
    entities,
    affectedRoles,
    impactMonths,
    industryId,
    industryName: industryNode(industryId)?.name ?? industryLabel(industryId),
    starOwner: { id: post.authorId, name: authorName, image: authorImage },
    starOwnerId: post.authorId,
    starOwnerName: authorName,
    starOwnerImage: authorImage,
    dedupeKey,
    evidenceCount: 1,
    viewCount: 0,
    confidence,
    createdAt: now,
    updatedAt: now,
  }
  try {
    await events.insertOne(first)
  } catch (e) {
    if ((e as { code?: number }).code !== 11000) throw e
    const winner = await events.findOne({ dedupeKey })
    return winner ? addCoEvidence(winner) : null
  }
  await evidenceCol.insertOne({
    eventId,
    postId: post.id,
    authorId: post.authorId,
    authorName,
    role: 'first',
    quote,
    createdAt: now,
  })
  return eventId
}

function starOwnerIdOf(doc: EventDoc): string {
  return doc.starOwnerId || doc.starOwner?.id || ''
}

function fallbackStarOwner(doc: EventDoc): StarOwner | null {
  const id = starOwnerIdOf(doc)
  if (!id) return null
  return {
    id,
    name: doc.starOwner?.name || doc.starOwnerName || id,
    image: doc.starOwner?.image || doc.starOwnerImage || '',
  }
}

/** 展示用：优先读当前名片，避免事件里镜像的旧昵称/头像和主页不一致 */
async function liveStarOwners(docs: EventDoc[]): Promise<Map<string, StarOwner>> {
  const ids = [...new Set(docs.map(starOwnerIdOf).filter(Boolean))]
  const cards = await getUserCardsByIds(ids)
  const out = new Map<string, StarOwner>()
  for (const id of ids) {
    const card = cards.get(id)
    if (!card) continue
    out.set(id, { id, name: card.displayName, image: card.image })
  }
  return out
}

function toClientEvent(
  doc: EventDoc,
  topicInfluence = 0,
  liveOwners?: Map<string, StarOwner>,
): IndustryEvent {
  const {
    _id,
    starOwner: _snap,
    starOwnerId: _a,
    starOwnerName: _b,
    starOwnerImage: _c,
    dedupeKey: _k,
    updatedAt: _d,
    deletedAt: _e,
    ...rest
  } = doc as EventDoc & { _id?: unknown }
  const id = starOwnerIdOf(doc)
  return {
    ...rest,
    impactMonths: rest.impactMonths ?? 0,
    industryName: rest.industryName || industryNode(rest.industryId)?.name || industryLabel(rest.industryId),
    starOwner: (id ? liveOwners?.get(id) : undefined) ?? fallbackStarOwner(doc),
    topicInfluence,
  }
}

/** 话题影响力 = 话题下所有相关博客（含 Star 首帖）的博客收益之和；帖子删除前的收益照样计入 */
async function topicInfluenceOf(db: Db, eventIds: string[]): Promise<Map<string, number>> {
  if (!eventIds.length) return new Map()
  const evidence = await db
    .collection<EvidenceDoc>('event_evidence')
    .find({ eventId: { $in: eventIds } })
    .project<{ eventId: string; postId: string }>({ _id: 0, eventId: 1, postId: 1 })
    .toArray()
  const earned = await earningsByPost(db, evidence.map((row) => row.postId))
  const totals = new Map<string, number>()
  for (const row of evidence) totals.set(row.eventId, (totals.get(row.eventId) ?? 0) + (earned.get(row.postId) ?? 0))
  return totals
}

export async function listIndustryEvents(industryId: string, limit = 30): Promise<IndustryEvent[]> {
  if (!mongoEnabled() || !isIndustryId(industryId)) return []
  const db = await getDb()
  // 父行业时间轴包含子孙行业事件，避免选「全部父行业」时几乎为空
  const scope = industrySubtreeIds(industryId)
  const rows = await db
    .collection<EventDoc>('industry_events')
    .find({ industryId: { $in: scope }, deletedAt: { $exists: false } })
    .sort({ eventDate: -1, createdAt: -1 })
    .limit(Math.min(Math.max(limit, 1), 60))
    .toArray()
  const [influence, owners] = await Promise.all([
    topicInfluenceOf(db, rows.map((row) => row.id)),
    liveStarOwners(rows),
  ])
  return rows.map((row) => toClientEvent(row, influence.get(row.id) ?? 0, owners))
}

export async function getIndustryEventDetail(id: string, viewerId: string | null): Promise<IndustryEventDetail | null> {
  if (!mongoEnabled()) return null
  const db = await getDb()
  const events = db.collection<EventDoc>('industry_events')
  const doc = await events.findOne({ id, deletedAt: { $exists: false } })
  if (!doc) return null
  if (viewerId && viewerId !== doc.starOwnerId) {
    const key = `${id}:${viewerId}:${shanghaiDay()}`
    try {
      await db.collection('event_views').insertOne({ key, eventId: id, userId: viewerId, createdAt: new Date().toISOString() })
      await events.updateOne({ id }, { $inc: { viewCount: 1 } })
      doc.viewCount += 1
    } catch { /* 同日重复查看不重复计数 */ }
  }
  const [evidence, influence, owners] = await Promise.all([
    db.collection<EvidenceDoc>('event_evidence').find({ eventId: id }).sort({ createdAt: 1 }).limit(30).toArray(),
    topicInfluenceOf(db, [id]),
    liveStarOwners([doc]),
  ])
  const evidenceClean = evidence.map(({ eventId: _eventId, ...rest }) => rest)
  const posts = await visibleEvidencePosts(evidenceClean, viewerId)
  const topicInfluence = influence.get(id) ?? 0
  return {
    ...toClientEvent(doc, topicInfluence, owners),
    evidence: evidenceClean,
    posts,
    starDividend: starDividendOf(topicInfluence),
  }
}

/** 按证据顺序返回观看者可见的原帖：排除已删除、互相拉黑和不可见的好友帖 */
async function visibleEvidencePosts(evidence: EventEvidence[], viewerId: string | null): Promise<EventPost[]> {
  if (!evidence.length) return []
  const [docs, hidden, peers] = await Promise.all([
    (await getDb())
      .collection<PostDoc>('posts')
      .find({ id: { $in: evidence.map((e) => e.postId) }, deletedAt: { $exists: false } })
      .toArray(),
    hiddenUserIds(viewerId),
    viewerId ? listPeerIds(viewerId) : Promise.resolve([] as string[]),
  ])
  const visible = docs.filter((d) =>
    !hidden.has(d.authorId) &&
    (d.visibility !== 'friends' || d.authorId === viewerId || peers.includes(d.authorId)))
  const byId = new Map((await hydratePosts(visible, viewerId)).map((p) => [p.id, p]))
  return evidence.flatMap((e) => {
    const post = byId.get(e.postId)
    return post ? [{ role: e.role, quote: e.quote, post }] : []
  })
}

/** 帖子所在话题的 Star Owner：帖子有了新收益，他们的分红也跟着变 */
export async function starOwnersOfPost(postId: string): Promise<string[]> {
  if (!mongoEnabled()) return []
  const db = await getDb()
  const eventIds = await db.collection<EvidenceDoc>('event_evidence').distinct('eventId', { postId })
  if (!eventIds.length) return []
  const owners = await db
    .collection<EventDoc>('industry_events')
    .distinct('starOwnerId', { id: { $in: eventIds }, deletedAt: { $exists: false } })
  return owners.filter((id): id is string => typeof id === 'string' && id.length > 0)
}

/** Star 分红：名下每个话题按话题影响力的 20% 额外发放；含 Owner 自己的相关博客，不扣博客作者收益 */
export async function starDividendsFor(userId: string): Promise<number> {
  if (!mongoEnabled()) return 0
  const db = await getDb()
  const ids = await db
    .collection<EventDoc>('industry_events')
    .distinct('id', { starOwnerId: userId, deletedAt: { $exists: false } })
  const influence = await topicInfluenceOf(db, ids)
  return ids.reduce((sum, id) => sum + starDividendOf(influence.get(id) ?? 0), 0)
}

/** 我的 Star：只列出自己首发的话题，后来加入话题的博客不算 */
export async function listMyStars(userId: string): Promise<{ items: MyStarItem[]; topicInfluence: number; dividend: number }> {
  if (!mongoEnabled()) return { items: [], topicInfluence: 0, dividend: 0 }
  const db = await getDb()
  const events = await db
    .collection<EventDoc>('industry_events')
    .find({ starOwnerId: userId, deletedAt: { $exists: false } })
    .sort({ createdAt: -1 })
    .toArray()
  const ids = events.map((event) => event.id)
  const [influence, firstRows, owners] = await Promise.all([
    topicInfluenceOf(db, ids),
    ids.length
      ? db.collection<EvidenceDoc>('event_evidence').find({ eventId: { $in: ids }, role: 'first' }).toArray()
      : Promise.resolve([] as EvidenceDoc[]),
    liveStarOwners(events),
  ])
  const firstByEvent = new Map(firstRows.map((row) => [row.eventId, row]))
  const items = events.map((event): MyStarItem => {
    const topicInfluence = influence.get(event.id) ?? 0
    const first = firstByEvent.get(event.id)
    return {
      event: toClientEvent(event, topicInfluence, owners),
      quote: first?.quote ?? '',
      postId: first?.postId ?? '',
      dividend: starDividendOf(topicInfluence),
    }
  })
  return {
    items,
    topicInfluence: items.reduce((sum, item) => sum + item.event.topicInfluence, 0),
    dividend: items.reduce((sum, item) => sum + item.dividend, 0),
  }
}

const EVENT_INDUSTRY_REPAIR = 'event-industry-from-content-v1'
const EVENT_IMPACT_CLAMP_REPAIR = 'event-impact-clamp-v2'
const EVENT_DEDUP_MERGE_REPAIR = 'event-dedupe-merge-v1'

/**
 * 一次性纠偏：标题/摘要明显不属于当前 industryId 的事件，改挂到关键词推断行业；
 * 若目标行业已有同题事件则软删，避免时间轴继续串台。
 */
export async function repairMismatchedEventIndustries(db?: Db): Promise<{ moved: number; removed: number }> {
  if (!mongoEnabled()) return { moved: 0, removed: 0 }
  const database = db ?? (await getDb())
  const migrations = database.collection<{ _id: string; completedAt: Date }>('schema_migrations')
  if (await migrations.findOne({ _id: EVENT_INDUSTRY_REPAIR })) return { moved: 0, removed: 0 }

  const events = database.collection<EventDoc>('industry_events')
  const rows = await events.find({ deletedAt: { $exists: false } }).limit(3000).toArray()
  let moved = 0
  let removed = 0
  const now = new Date().toISOString()

  for (const row of rows) {
    const entities = row.entities ?? []
    const text = [row.title, row.summary, ...entities].join(' ')
    const nextId = resolveEventIndustry({
      title: row.title,
      summary: row.summary,
      entities,
      postIndustryIds: [row.industryId],
    })
    if (!nextId) {
      if (!industryKeywordHit(row.industryId, text)) {
        await events.updateOne({ id: row.id }, { $set: { deletedAt: now, updatedAt: now } })
        removed += 1
      }
      continue
    }
    if (nextId === row.industryId || industriesRelated(nextId, row.industryId)) continue

    const dedupeKey = `${nextId}|${row.eventDate}|${normalizeText(row.title)}`
    const clash = await events.findOne({ dedupeKey, deletedAt: { $exists: false } })
    if (clash && clash.id !== row.id) {
      await events.updateOne({ id: row.id }, { $set: { deletedAt: now, updatedAt: now } })
      removed += 1
      continue
    }
    try {
      await events.updateOne(
        { id: row.id },
        {
          $set: {
            industryId: nextId,
            industryName: industryNode(nextId)?.name ?? industryLabel(nextId),
            dedupeKey,
            updatedAt: now,
          },
        },
      )
      moved += 1
    } catch (e) {
      if ((e as { code?: number }).code === 11000) {
        await events.updateOne({ id: row.id }, { $set: { deletedAt: now, updatedAt: now } })
        removed += 1
      } else {
        throw e
      }
    }
  }

  await migrations.updateOne(
    { _id: EVENT_INDUSTRY_REPAIR },
    { $setOnInsert: { completedAt: new Date() } },
    { upsert: true },
  )
  return { moved, removed }
}

/**
 * 合并历史重复事件节点：同一根行业子树内、标题/摘要高度相似的事件收成一条，
 * 证据迁到保留事件上，重复节点软删，避免时间轴同一件事出现多条。
 */
export async function mergeDuplicateIndustryEvents(db?: Db): Promise<number> {
  if (!mongoEnabled()) return 0
  const database = db ?? (await getDb())
  const migrations = database.collection<{ _id: string; completedAt: Date }>('schema_migrations')
  if (await migrations.findOne({ _id: EVENT_DEDUP_MERGE_REPAIR })) return 0

  const events = database.collection<EventDoc>('industry_events')
  const evidenceCol = database.collection<EvidenceDoc>('event_evidence')
  const rows = await events
    .find({ deletedAt: { $exists: false } })
    .sort({ createdAt: 1 })
    .limit(4000)
    .toArray()
  const now = new Date().toISOString()
  const removed = new Set<string>()
  let merged = 0

  for (let i = 0; i < rows.length; i++) {
    const keep = rows[i]!
    if (removed.has(keep.id)) continue
    for (let j = i + 1; j < rows.length; j++) {
      const other = rows[j]!
      if (removed.has(other.id)) continue
      const keepRoot = industryIdPath(keep.industryId)[0] ?? keep.industryId
      const otherRoot = industryIdPath(other.industryId)[0] ?? other.industryId
      if (keepRoot !== otherRoot) continue
      const days = Math.abs(Date.parse(keep.eventDate) - Date.parse(other.eventDate)) / 86_400_000
      if (Number.isFinite(days) && days > 120) continue
      const score = eventSimilarity(keep, {
        title: other.title,
        summary: other.summary,
        entities: other.entities,
        eventType: other.eventType,
        eventDate: other.eventDate,
      })
      if (score < 0.55) continue

      const evidence = await evidenceCol.find({ eventId: other.id }).toArray()
      for (const row of evidence) {
        try {
          await evidenceCol.updateOne(
            { eventId: other.id, postId: row.postId },
            { $set: { eventId: keep.id, role: row.role === 'first' ? 'co' : row.role } },
          )
        } catch (e) {
          if ((e as { code?: number }).code === 11000) {
            await evidenceCol.deleteOne({ eventId: other.id, postId: row.postId })
          } else {
            throw e
          }
        }
      }
      await evidenceCol.deleteMany({ eventId: other.id })
      const evidenceCount = await evidenceCol.countDocuments({ eventId: keep.id })
      keep.evidenceCount = evidenceCount
      keep.confidence = Math.max(keep.confidence, other.confidence)
      await events.updateOne(
        { id: keep.id },
        {
          $set: {
            evidenceCount,
            confidence: keep.confidence,
            updatedAt: now,
          },
        },
      )
      await events.updateOne({ id: other.id }, { $set: { deletedAt: now, updatedAt: now } })
      removed.add(other.id)
      merged += 1
    }
  }

  await migrations.updateOne(
    { _id: EVENT_DEDUP_MERGE_REPAIR },
    { $setOnInsert: { completedAt: new Date() } },
    { upsert: true },
  )
  return merged
}

/** 把历史过大的单事件寿命冲击收束到 ±EVENT_IMPACT_LIMIT，避免旧数据继续拖垮叶子行业 */
export async function clampOversizedEventImpacts(db?: Db): Promise<number> {
  if (!mongoEnabled()) return 0
  const database = db ?? (await getDb())
  const migrations = database.collection<{ _id: string; completedAt: Date }>('schema_migrations')
  if (await migrations.findOne({ _id: EVENT_IMPACT_CLAMP_REPAIR })) return 0

  const events = database.collection<EventDoc>('industry_events')
  const rows = await events
    .find({
      deletedAt: { $exists: false },
      $or: [{ impactMonths: { $gt: EVENT_IMPACT_LIMIT } }, { impactMonths: { $lt: -EVENT_IMPACT_LIMIT } }],
    })
    .project<{ id: string; impactMonths: number }>({ id: 1, impactMonths: 1 })
    .toArray()
  const now = new Date().toISOString()
  let updated = 0
  for (const row of rows) {
    const next = Math.max(-EVENT_IMPACT_LIMIT, Math.min(EVENT_IMPACT_LIMIT, row.impactMonths))
    if (next === row.impactMonths) continue
    await events.updateOne({ id: row.id }, { $set: { impactMonths: next, updatedAt: now } })
    updated += 1
  }
  await migrations.updateOne(
    { _id: EVENT_IMPACT_CLAMP_REPAIR },
    { $setOnInsert: { completedAt: new Date() } },
    { upsert: true },
  )
  return updated
}

/** 各行业自身事件对寿命的原始累计（未上卷、未封顶） */
async function rawIndustryEventShifts(): Promise<Map<string, number>> {
  if (!mongoEnabled()) return new Map()
  const rows = await (await getDb())
    .collection<EventDoc>('industry_events')
    .aggregate<{ _id: string; total: number }>([
      { $match: { deletedAt: { $exists: false }, impactMonths: { $ne: 0, $exists: true } } },
      { $group: { _id: '$industryId', total: { $sum: '$impactMonths' } } },
    ])
    .toArray()
  return new Map(rows.map((row) => [row._id, row.total]))
}

/**
 * 各行业事件对基准寿命的累计修正（月）。
 * 自身全额；子孙先换成相对子行业基准的 %，再 ×0.15^n 衰减后乘父行业基准；
 * 子孙合计再封顶 ±3，整体 tanh 软封顶 ±8。
 */
export async function industryEventShifts(): Promise<Map<string, number>> {
  const raw = await rawIndustryEventShifts()
  if (!raw.size) return new Map()
  const out = new Map<string, number>()
  for (const node of INDUSTRIES) {
    let own = 0
    let descendant = 0
    for (const id of industrySubtreeIds(node.id)) {
      const amount = raw.get(id) ?? 0
      if (!amount) continue
      if (id === node.id) own += amount
      else descendant += eventImpactForViewer(node.id, id, amount)
    }
    const shift = finalizeIndustryShift(own, descendant)
    if (shift) out.set(node.id, shift)
  }
  return out
}

export async function industryEventShift(industryId: string): Promise<number> {
  return (await industryEventShifts()).get(industryId) ?? 0
}

/** 行业寿命走势：与 industryEventShift 相同的衰减 + 子孙封顶 + 软封顶 */
export async function industryTrend(industryId: string, baselineMonths: number): Promise<IndustryTrendPoint[]> {
  const today = shanghaiDay()
  if (!mongoEnabled()) return [{ date: today, months: baselineMonths }]
  const scope = industrySubtreeIds(industryId)
  const rows = await (await getDb())
    .collection<EventDoc>('industry_events')
    .find({ industryId: { $in: scope }, deletedAt: { $exists: false }, impactMonths: { $ne: 0, $exists: true } })
    .project<{ id: string; industryId: string; eventDate: string; impactMonths: number }>({
      id: 1,
      industryId: 1,
      eventDate: 1,
      impactMonths: 1,
    })
    .sort({ eventDate: 1, createdAt: 1 })
    .limit(200)
    .toArray()
  if (!rows.length) return [{ date: today, months: baselineMonths }]
  let own = 0
  let descendant = 0
  const points: IndustryTrendPoint[] = [{ date: rows[0]!.eventDate.slice(0, 10), months: baselineMonths }]
  for (const row of rows) {
    if (row.industryId === industryId) own += row.impactMonths
    else descendant += eventImpactForViewer(industryId, row.industryId, row.impactMonths)
    points.push({
      date: row.eventDate.slice(0, 10),
      months: baselineMonths + finalizeIndustryShift(own, descendant),
      eventId: row.id,
    })
  }
  points.push({ date: today, months: baselineMonths + finalizeIndustryShift(own, descendant) })
  return points
}

const BACKFILL_AI_EVENTS = 'backfill-ai-user-events-v1'
const BACKFILL_JOB = 'backfill-ai-user-events'
const BACKFILL_LOCK_MS = 2 * 60 * 60 * 1000

export type AiEventBackfillResult = {
  scanned: number
  recorded: number
  skipped: number
  failed: number
  remaining: number
}

/** 找出原 AI 人设 / 行业账号自动化帖里还没进时间轴的博客 */
async function listFormerAiPostsMissingEvents(db: Db, limit: number): Promise<PostDoc[]> {
  const [personaAuthors, digestAuthors, apiAuthors, phoneUsers] = await Promise.all([
    db.collection('automation_tasks').distinct('userId', { kind: 'persona' }),
    db.collection('posts').distinct('authorId', { 'automation.kind': 'persona_digest' }),
    db.collection('posts').distinct('authorId', { 'automation.kind': 'api' }),
    db
      .collection<{ id: string }>('users')
      .find({ phone: /^13800002/ })
      .project<{ id: string }>({ _id: 0, id: 1 })
      .toArray(),
  ])
  const authorIds = [
    ...new Set(
      [...personaAuthors, ...digestAuthors, ...apiAuthors, ...phoneUsers.map((u) => u.id)].filter(
        (id): id is string => typeof id === 'string' && id.length > 0,
      ),
    ),
  ]
  if (!authorIds.length) return []

  const evidenced = new Set(await db.collection('event_evidence').distinct('postId'))
  const rows = await db
    .collection<PostDoc>('posts')
    .find({
      authorId: { $in: authorIds },
      deletedAt: { $exists: false },
      kind: { $nin: ['find_people', 'game'] },
      industryIds: { $exists: true, $ne: [] },
    })
    .sort({ createdAt: 1 })
    .limit(Math.max(limit * 4, 400))
    .toArray()

  return rows.filter((p) => String(p.body ?? '').length >= 60 && !evidenced.has(p.id)).slice(0, limit)
}

/**
 * 回填原 AI 人设 / 行业自动化账号未进时间轴的博客事件。
 * 幂等：已有 event_evidence 的帖会跳过；LLM 判定非事件记为 skipped。
 */
export async function backfillFormerAiUserEvents(
  opts: { limit?: number; db?: Db } = {},
): Promise<AiEventBackfillResult> {
  if (!mongoEnabled()) return { scanned: 0, recorded: 0, skipped: 0, failed: 0, remaining: 0 }
  if (!resolveLlmConfig().apiKey) {
    console.warn('[events] ai backfill skipped: no llm key')
    return { scanned: 0, recorded: 0, skipped: 0, failed: 0, remaining: 0 }
  }
  const db = opts.db ?? (await getDb())
  const limit = Math.max(1, Math.min(opts.limit ?? 80, 300))
  const posts = await listFormerAiPostsMissingEvents(db, limit)
  let recorded = 0
  let skipped = 0
  let failed = 0
  for (const post of posts) {
    try {
      const eventId = await extractAndRecordEvent(post)
      if (eventId) recorded += 1
      else skipped += 1
    } catch (e) {
      failed += 1
      console.warn('[events] ai backfill post failed', post.id, e instanceof Error ? e.message : e)
    }
  }
  const remaining = (await listFormerAiPostsMissingEvents(db, 1)).length > 0 ? 1 : 0
  return { scanned: posts.length, recorded, skipped, failed, remaining }
}

/** 部署后异步回填；用 jobs 锁避免多实例抢跑，分批直到完成再写 migration */
export async function scheduleFormerAiEventBackfill(db: Db): Promise<void> {
  const migrations = db.collection<{ _id: string; completedAt: Date }>('schema_migrations')
  if (await migrations.findOne({ _id: BACKFILL_AI_EVENTS })) return
  try {
    await db.collection('jobs').insertOne({
      _id: BACKFILL_JOB as unknown as never,
      expiresAt: new Date(Date.now() + BACKFILL_LOCK_MS),
    })
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return
    throw e
  }
  void (async () => {
    try {
      let rounds = 0
      while (rounds < 40) {
        rounds += 1
        const result = await backfillFormerAiUserEvents({ limit: 40, db })
        console.log('[events] ai backfill batch', { rounds, ...result })
        if (result.scanned === 0 || result.remaining === 0) {
          await migrations.updateOne(
            { _id: BACKFILL_AI_EVENTS },
            { $setOnInsert: { completedAt: new Date() } },
            { upsert: true },
          )
          break
        }
      }
    } catch (e) {
      console.error('[events] ai backfill crashed', e)
    } finally {
      await db.collection('jobs').deleteOne({ _id: BACKFILL_JOB as unknown as never }).catch(() => {})
    }
  })()
}
