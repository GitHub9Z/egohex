import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { getUserCard } from '@server/profile/cardRepository'
import { chatJsonCompletion } from '@server/llm/chatJson'
import { resolveLlmConfig } from '@server/llm/config'
import { industryLabel, industryNode, isIndustryId } from '@/data/industryTaxonomy'
import type { EventEvidence, IndustryEvent, IndustryEventDetail, IndustryEventType, IndustryTrendPoint } from '@/types/events'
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
  confidence?: number
}

type EventDoc = IndustryEvent & {
  firstWitnessId?: string
  firstWitnessName?: string
  firstWitnessImage?: string
  updatedAt: string
  deletedAt?: string
}

const SYSTEM = `你是 EgoHex 的行业事件提取器。判断一段博客是否描述了一个“已经发生的行业事件”，而不是纯观点、教程、广告或情绪表达。
只输出 JSON：
{"isEvent":true|false,"title":"不超过30字的事件标题","eventType":"policy|technology|product|capital|organization|regulation|market|other","occurredAt":"YYYY-MM-DD 或 YYYY-MM 或 YYYY","timePrecision":"day|month|quarter|year|inferred","summary":"一句话说明发生了什么及影响","entities":["公司/机构/产品/政策名"],"affectedRoles":["可能受影响的岗位"],"evidenceQuote":"必须逐字引用博客中支持该事件的句子","confidence":0到1}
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

  const card = await getUserCard(post.authorId)
  const witnessName = card?.displayName ?? 'EgoHex 用户'
  const witnessImage = card?.image ?? ''
  let eventId: string
  if (best && bestScore >= 0.62) {
    eventId = best.id
    const exists = await evidenceCol.findOne({ eventId, postId: post.id })
    if (exists) return eventId
    await evidenceCol.insertOne({
      eventId,
      postId: post.id,
      authorId: post.authorId,
      authorName: witnessName,
      role: 'co',
      quote: parsed.evidenceQuote.slice(0, 500),
      createdAt: new Date().toISOString(),
    })
    await events.updateOne(
      { id: eventId },
      { $inc: { evidenceCount: 1 }, $set: { updatedAt: new Date().toISOString(), confidence: Math.max(best.confidence, confidence) } },
    )
    return eventId
  }

  eventId = randomUUID()
  const now = new Date().toISOString()
  const first: EventDoc = {
    id: eventId,
    title,
    eventType,
    eventDate,
    timePrecision: precision,
    summary,
    entities,
    affectedRoles,
    industryId,
    industryName: industryNode(industryId)?.name ?? industryLabel(industryId),
    firstWitness: { id: post.authorId, name: witnessName, image: witnessImage },
    firstWitnessId: post.authorId,
    firstWitnessName: witnessName,
    firstWitnessImage: witnessImage,
    evidenceCount: 1,
    viewCount: 0,
    confidence,
    createdAt: now,
    updatedAt: now,
  }
  // 并发保护：同一标题/行业/日期只允许一个事件成为首发
  try {
    await events.insertOne(first)
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return null
    throw e
  }
  await evidenceCol.insertOne({
    eventId,
    postId: post.id,
    authorId: post.authorId,
    authorName: witnessName,
    role: 'first',
    quote: parsed.evidenceQuote.slice(0, 500),
    createdAt: now,
  })
  return eventId
}

function toClientEvent(doc: EventDoc): IndustryEvent {
  const { firstWitnessId: _a, firstWitnessName: _b, firstWitnessImage: _c, updatedAt: _d, deletedAt: _e, ...rest } = doc
  return rest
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
  if (viewerId) {
    const key = `${id}:${viewerId}:${new Date().toISOString().slice(0, 10)}`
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
  return { ...toClientEvent(doc), evidence: evidenceClean, witnessInfluence: witnessInfluenceOf(doc) }
}

export async function witnessInfluenceFor(userId: string): Promise<number> {
  if (!mongoEnabled()) return 0
  const rows = await (await getDb())
    .collection<EventDoc>('industry_events')
    .find({ firstWitnessId: userId, deletedAt: { $exists: false } })
    .project<{ evidenceCount: number; viewCount: number }>({ evidenceCount: 1, viewCount: 1 })
    .toArray()
  return Math.min(40, rows.reduce((sum, row) => sum + witnessInfluenceOf({ evidenceCount: row.evidenceCount ?? 1, viewCount: row.viewCount ?? 0 }), 0))
}

export type MyWitnessItem = {
  event: IndustryEvent
  role: 'first' | 'co'
  quote: string
  linkedAt: string
  witnessInfluence: number
}

export async function listMyWitnesses(userId: string): Promise<MyWitnessItem[]> {
  if (!mongoEnabled()) return []
  const db = await getDb()
  const evidenceCol = db.collection<EventEvidence & { eventId: string }>('event_evidence')
  const [firstEvents, evidenceRows] = await Promise.all([
    db.collection<EventDoc>('industry_events').find({ firstWitnessId: userId, deletedAt: { $exists: false } }).sort({ eventDate: -1 }).toArray(),
    evidenceCol.find({ authorId: userId, role: 'co' }).sort({ createdAt: -1 }).limit(200).toArray(),
  ])
  const coIds = [...new Set(evidenceRows.map((row) => row.eventId))]
  const coEvents = coIds.length
    ? await db.collection<EventDoc>('industry_events').find({ id: { $in: coIds }, deletedAt: { $exists: false } }).toArray()
    : []
  const eventMap = new Map<string, EventDoc>()
  for (const event of [...firstEvents, ...coEvents]) eventMap.set(event.id, event)
  const items: MyWitnessItem[] = firstEvents.map((event) => ({
    event: toClientEvent(event),
    role: 'first',
    quote: '',
    linkedAt: event.createdAt,
    witnessInfluence: witnessInfluenceOf(event),
  }))
  for (const row of evidenceRows) {
    const event = eventMap.get(row.eventId)
    if (!event) continue
    items.push({
      event: toClientEvent(event),
      role: 'co',
      quote: row.quote,
      linkedAt: row.createdAt,
      witnessInfluence: 0,
    })
  }
  return items.sort((a, b) => b.linkedAt.localeCompare(a.linkedAt))
}

export async function industryTrend(industryId: string, current: { months: number; replacementPct: number }): Promise<IndustryTrendPoint[]> {
  if (!mongoEnabled()) return [{ date: new Date().toISOString().slice(0, 10), ...current }]
  const db = await getDb()
  const col = db.collection<{ industryId: string; date: string; months: number; replacementPct: number }>('industry_runway_snapshots')
  const date = new Date().toISOString().slice(0, 10)
  await col.updateOne(
    { industryId, date },
    { $set: { industryId, date, months: current.months, replacementPct: current.replacementPct } },
    { upsert: true },
  ).catch(() => {})
  const rows = await col.find({ industryId }).sort({ date: 1 }).limit(180).toArray()
  return rows.slice(-90).map(({ date: d, months, replacementPct }) => ({ date: d, months, replacementPct }))
}
