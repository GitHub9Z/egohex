import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { getUserCard } from '@server/profile/cardRepository'
import { chatJsonCompletion } from '@server/llm/chatJson'
import { resolveLlmConfig } from '@server/llm/config'
import { listPeerIds } from '@server/network/repository'
import { hiddenUserIds } from '@server/social/blocks'
import { hydratePosts } from '@server/social/posts/hydrate'
import { industryLabel, industryNode, isIndustryId } from '@/data/industryTaxonomy'
import type { EventEvidence, EventPost, IndustryEvent, IndustryEventDetail, IndustryEventType, IndustryTrendPoint } from '@/types/events'
import type { PostDoc } from '@/types/post'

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
}

type EventDoc = IndustryEvent & {
  firstWitnessId?: string
  firstWitnessName?: string
  firstWitnessImage?: string
  /** industryId|eventDate|归一化标题，唯一索引保证并发发布时只产生一个首发 */
  dedupeKey?: string
  updatedAt: string
  deletedAt?: string
}

/** 单个用户从首发见证获得的影响力上限 */
export const WITNESS_INFLUENCE_CAP = 40
/** 单个事件对行业寿命的影响上限（月） */
const EVENT_IMPACT_LIMIT = 12
/** 事件累计对行业基准寿命的修正上限（月），防止刷事件把行业寿命推到极端 */
export const EVENT_SHIFT_LIMIT = 36

function shanghaiDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

const SYSTEM = `你是 EgoHex 的行业事件提取器。判断一段博客是否描述了一个“已经发生的行业事件”，而不是纯观点、教程、广告或情绪表达。
只输出 JSON：
{"isEvent":true|false,"title":"不超过30字的事件标题","eventType":"policy|technology|product|capital|organization|regulation|market|other","occurredAt":"YYYY-MM-DD 或 YYYY-MM 或 YYYY","timePrecision":"day|month|quarter|year|inferred","summary":"一句话说明发生了什么及影响","entities":["公司/机构/产品/政策名"],"affectedRoles":["可能受影响的岗位"],"evidenceQuote":"必须逐字引用博客中支持该事件的句子","lifespanImpactMonths":-12到12的整数,"confidence":0到1}
lifespanImpactMonths 表示该事件让这个行业的从业者“距离被 AI 大规模替代的时间”变化多少个月：加速 AI 替代（如大模型落地、自动化上线、裁员转 AI）为负；延缓替代（如监管要求人工复核、AI 应用受限、新增人工岗位需求）为正；影响不明确为 0。普通事件通常在 ±1 到 ±4，只有全行业级别的重大政策或技术突破才超过 ±6。
没有明确事件时 isEvent=false。禁止编造事实，禁止引用博客中不存在的原文。`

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
  const timeScore = Number.isFinite(days) ? Math.max(0, 1 - days / 60) : 0
  const typeScore = a.eventType === b.eventType ? 1 : 0
  return titleSim * 0.3 + summarySim * 0.2 + entitySim * 0.25 + timeScore * 0.15 + typeScore * 0.1
}

function witnessInfluenceOf(event: Pick<IndustryEvent, 'evidenceCount' | 'viewCount'>): number {
  return Math.max(0, 5 + Math.min(40, Math.max(0, event.evidenceCount - 1) * 1.5 + event.viewCount * 0.5))
}

export async function extractAndRecordEvent(post: PostDoc): Promise<string | null> {
  if (!mongoEnabled() || !post.body || post.body.length < 60) return null
  if (!post.industryIds?.length) return null
  if (!resolveLlmConfig().apiKey) return null
  const card = await getUserCard(post.authorId)
  // AI 角色批量发帖不参与见证，避免抢走真人的首发
  if (card?.isAiPersona) return null

  const parsed = await chatJsonCompletion<Extracted>(
    SYSTEM,
    `发布日期：${post.createdAt.slice(0, 10)}\n标题：${post.title ?? ''}\n正文：\n${post.body.slice(0, 4000)}`,
    { temperature: 0.1, maxTokens: 700 },
  ).catch(() => null)
  if (!parsed?.isEvent || !parsed.title || !parsed.evidenceQuote) return null
  const confidence = Number(parsed.confidence ?? 0)
  if (confidence < 0.72) return null
  if (!normalizeText(post.body).includes(normalizeText(parsed.evidenceQuote))) return null

  const industryId = post.industryIds.find((id) => isIndustryId(id) && id !== 'other') ?? post.industryIds[0]!
  if (!isIndustryId(industryId)) return null
  const eventType: IndustryEventType = EVENT_TYPES.includes(parsed.eventType as IndustryEventType)
    ? (parsed.eventType as IndustryEventType)
    : 'other'
  const { date: eventDate, precision } = normalizeDate(parsed.occurredAt, post.createdAt)
  const summary = String(parsed.summary ?? parsed.title).trim().slice(0, 240)
  const entities = (Array.isArray(parsed.entities) ? parsed.entities : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 8)
  const affectedRoles = (Array.isArray(parsed.affectedRoles) ? parsed.affectedRoles : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 8)
  const title = String(parsed.title).trim().slice(0, 48)
  const rawImpact = Math.round(Number(parsed.lifespanImpactMonths ?? 0))
  const impactMonths = Number.isFinite(rawImpact) ? Math.max(-EVENT_IMPACT_LIMIT, Math.min(EVENT_IMPACT_LIMIT, rawImpact)) : 0
  const db = await getDb()
  const events = db.collection<EventDoc>('industry_events')
  const evidenceCol = db.collection<EventEvidence & { eventId: string }>('event_evidence')
  const since = new Date(Date.parse(post.createdAt) - 120 * 86_400_000).toISOString()
  const candidates = await events
    .find({ industryId, deletedAt: { $exists: false }, createdAt: { $gte: since } })
    .limit(60)
    .toArray()
  const candidate = { title, summary, entities, eventType, eventDate }
  let best: EventDoc | null = null
  let bestScore = 0
  for (const row of candidates) {
    const score = eventSimilarity(row, candidate)
    if (score > bestScore) { bestScore = score; best = row }
  }

  const witnessName = card?.displayName ?? 'EgoHex 用户'
  const witnessImage = card?.image ?? ''
  const quote = parsed.evidenceQuote.slice(0, 500)
  const addCoEvidence = async (target: EventDoc): Promise<string> => {
    try {
      await evidenceCol.insertOne({
        eventId: target.id,
        postId: post.id,
        authorId: post.authorId,
        authorName: witnessName,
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

  if (best && bestScore >= 0.62) return addCoEvidence(best)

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
    firstWitness: { id: post.authorId, name: witnessName, image: witnessImage },
    firstWitnessId: post.authorId,
    firstWitnessName: witnessName,
    firstWitnessImage: witnessImage,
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
    authorName: witnessName,
    role: 'first',
    quote,
    createdAt: now,
  })
  return eventId
}

function toClientEvent(doc: EventDoc): IndustryEvent {
  const { _id, firstWitnessId: _a, firstWitnessName: _b, firstWitnessImage: _c, dedupeKey: _k, updatedAt: _d, deletedAt: _e, ...rest } = doc as EventDoc & { _id?: unknown }
  return { ...rest, impactMonths: rest.impactMonths ?? 0 }
}

export async function listIndustryEvents(industryId: string, limit = 30): Promise<IndustryEvent[]> {
  if (!mongoEnabled() || !isIndustryId(industryId)) return []
  const rows = await (await getDb())
    .collection<EventDoc>('industry_events')
    .find({ industryId, deletedAt: { $exists: false } })
    .sort({ eventDate: -1, createdAt: -1 })
    .limit(Math.min(Math.max(limit, 1), 60))
    .toArray()
  return rows.map(toClientEvent)
}

export async function getIndustryEventDetail(id: string, viewerId: string | null): Promise<IndustryEventDetail | null> {
  if (!mongoEnabled()) return null
  const db = await getDb()
  const events = db.collection<EventDoc>('industry_events')
  const doc = await events.findOne({ id, deletedAt: { $exists: false } })
  if (!doc) return null
  if (viewerId && viewerId !== doc.firstWitnessId) {
    const key = `${id}:${viewerId}:${shanghaiDay()}`
    try {
      await db.collection('event_views').insertOne({ key, eventId: id, userId: viewerId, createdAt: new Date().toISOString() })
      await events.updateOne({ id }, { $inc: { viewCount: 1 } })
      doc.viewCount += 1
    } catch { /* 同日重复查看不重复计数 */ }
  }
  const evidence = await db
    .collection<EventEvidence & { eventId: string }>('event_evidence')
    .find({ eventId: id })
    .sort({ createdAt: 1 })
    .limit(30)
    .toArray()
  const evidenceClean = evidence.map(({ eventId: _eventId, ...rest }) => rest)
  const posts = await visibleEvidencePosts(evidenceClean, viewerId)
  return { ...toClientEvent(doc), evidence: evidenceClean, posts, witnessInfluence: witnessInfluenceOf(doc) }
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

export async function witnessInfluenceFor(userId: string): Promise<number> {
  if (!mongoEnabled()) return 0
  const rows = await (await getDb())
    .collection<EventDoc>('industry_events')
    .find({ firstWitnessId: userId, deletedAt: { $exists: false } })
    .project<{ evidenceCount: number; viewCount: number }>({ evidenceCount: 1, viewCount: 1 })
    .toArray()
  return Math.min(
    WITNESS_INFLUENCE_CAP,
    rows.reduce((sum, row) => sum + witnessInfluenceOf({ evidenceCount: row.evidenceCount ?? 1, viewCount: row.viewCount ?? 0 }), 0),
  )
}

export type MyWitnessItem = {
  event: IndustryEvent
  role: 'first' | 'co'
  quote: string
  postId: string
  linkedAt: string
  witnessInfluence: number
}

/** 每个事件只出现一次：首发优先，否则取最早的一份补充证据 */
export async function listMyWitnesses(userId: string): Promise<{ items: MyWitnessItem[]; totalInfluence: number }> {
  if (!mongoEnabled()) return { items: [], totalInfluence: 0 }
  const db = await getDb()
  const evidenceRows = await db
    .collection<EventEvidence & { eventId: string }>('event_evidence')
    .find({ authorId: userId })
    .sort({ createdAt: 1 })
    .limit(400)
    .toArray()
  const byEvent = new Map<string, EventEvidence & { eventId: string }>()
  for (const row of evidenceRows) {
    const prev = byEvent.get(row.eventId)
    if (!prev || (row.role === 'first' && prev.role !== 'first')) byEvent.set(row.eventId, row)
  }
  const events = byEvent.size
    ? await db.collection<EventDoc>('industry_events').find({ id: { $in: [...byEvent.keys()] }, deletedAt: { $exists: false } }).toArray()
    : []
  const items: MyWitnessItem[] = []
  let rawInfluence = 0
  for (const event of events) {
    const row = byEvent.get(event.id)!
    const isFirst = event.firstWitnessId === userId
    const influence = isFirst ? witnessInfluenceOf(event) : 0
    rawInfluence += influence
    items.push({
      event: toClientEvent(event),
      role: isFirst ? 'first' : 'co',
      quote: row.quote,
      postId: row.postId,
      linkedAt: row.createdAt,
      witnessInfluence: influence,
    })
  }
  items.sort((a, b) => b.linkedAt.localeCompare(a.linkedAt))
  return { items, totalInfluence: Math.min(WITNESS_INFLUENCE_CAP, rawInfluence) }
}

function clampShift(months: number): number {
  return Math.max(-EVENT_SHIFT_LIMIT, Math.min(EVENT_SHIFT_LIMIT, months))
}

/** 各行业事件对基准寿命的累计修正（月） */
export async function industryEventShifts(): Promise<Map<string, number>> {
  if (!mongoEnabled()) return new Map()
  const rows = await (await getDb())
    .collection<EventDoc>('industry_events')
    .aggregate<{ _id: string; total: number }>([
      { $match: { deletedAt: { $exists: false }, impactMonths: { $ne: 0, $exists: true } } },
      { $group: { _id: '$industryId', total: { $sum: '$impactMonths' } } },
    ])
    .toArray()
  return new Map(rows.map((row) => [row._id, clampShift(row.total)]))
}

export async function industryEventShift(industryId: string): Promise<number> {
  return (await industryEventShifts()).get(industryId) ?? 0
}

/** 行业寿命走势：从基准值出发，按事件发生顺序逐个叠加影响，最后一点落在今天 */
export async function industryTrend(industryId: string, baselineMonths: number): Promise<IndustryTrendPoint[]> {
  const today = shanghaiDay()
  if (!mongoEnabled()) return [{ date: today, months: baselineMonths }]
  const rows = await (await getDb())
    .collection<EventDoc>('industry_events')
    .find({ industryId, deletedAt: { $exists: false }, impactMonths: { $ne: 0, $exists: true } })
    .project<{ id: string; eventDate: string; impactMonths: number }>({ id: 1, eventDate: 1, impactMonths: 1 })
    .sort({ eventDate: 1, createdAt: 1 })
    .limit(200)
    .toArray()
  if (!rows.length) return [{ date: today, months: baselineMonths }]
  let total = 0
  const points: IndustryTrendPoint[] = [{ date: rows[0]!.eventDate.slice(0, 10), months: baselineMonths }]
  for (const row of rows) {
    total += row.impactMonths
    points.push({ date: row.eventDate.slice(0, 10), months: baselineMonths + clampShift(total), eventId: row.id })
  }
  points.push({ date: today, months: baselineMonths + clampShift(total) })
  return points
}
