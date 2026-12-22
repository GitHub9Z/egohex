import type { Db } from 'mongodb'

export type InfluenceAction = 'publish' | 'read' | 'like' | 'share' | 'comment' | 'endorse'

/** 博客收益：发布一次 + 他人互动；每人每篇每种只记一次，取消点赞、删评、删帖都不扣 */
export const INFLUENCE_POINTS: Record<InfluenceAction, number> = {
  publish: 5,
  read: 1,
  like: 2,
  share: 2,
  comment: 3,
  endorse: 5,
}

/** Star Owner 额外获得话题影响力的比例（含 Owner 自己的相关博客）；不从博客作者收益里扣 */
export const STAR_DIVIDEND_RATE = 0.2

export type InfluenceEntry = {
  postId: string
  authorId: string
  actorId: string
  action: InfluenceAction
  points: number
  createdAt: string
}

export const INFLUENCE_LEDGER = 'influence_ledger'
const migrationId = 'influence-ledger-v1'
const publishMigrationId = 'influence-publish-v1'

export function starDividendOf(topicInfluence: number): number {
  return Math.floor(topicInfluence * STAR_DIVIDEND_RATE)
}

type Account = { id: string; phone?: string; email?: string }
type Accounts = { byId: Map<string, Account> }

async function loadAccounts(db: Db, ids: string[]): Promise<Accounts> {
  const unique = [...new Set(ids)]
  const users = await db
    .collection<Account>('users')
    .find({ id: { $in: unique } })
    .project<Account>({ _id: 0, id: 1, phone: 1, email: 1 })
    .toArray()
  return { byId: new Map(users.map((u) => [u.id, u])) }
}

/** 自己、和作者同一手机号或邮箱的账号，互动都不产生收益 */
function countable(accounts: Accounts, authorId: string, actorId: string): boolean {
  if (!actorId || actorId === authorId) return false
  const actor = accounts.byId.get(actorId)
  if (!actor) return false
  const author = accounts.byId.get(authorId)
  if (author?.phone && author.phone === actor.phone) return false
  if (author?.email && author.email === actor.email) return false
  return true
}

async function insertEntries(db: Db, entries: InfluenceEntry[]): Promise<number> {
  if (!entries.length) return 0
  const ops = entries.map(({ postId, actorId, action, ...rest }) => ({
    updateOne: { filter: { postId, actorId, action }, update: { $setOnInsert: rest }, upsert: true },
  }))
  try {
    const res = await db.collection<InfluenceEntry>(INFLUENCE_LEDGER).bulkWrite(ops, { ordered: false })
    return res.upsertedCount
  } catch (e) {
    const err = e as { code?: number; result?: { upsertedCount?: number } }
    if (err.code === 11000) return err.result?.upsertedCount ?? 0
    throw e
  }
}

/** 记一笔博客收益；返回是否新增，重复互动或不计入时返回 false */
export async function recordInfluence(
  db: Db,
  post: { id: string; authorId: string },
  actorId: string,
  action: InfluenceAction,
): Promise<boolean> {
  if (!actorId) return false
  if (action === 'publish') {
    if (actorId !== post.authorId) return false
  } else if (actorId === post.authorId) {
    return false
  } else if (!countable(await loadAccounts(db, [post.authorId, actorId]), post.authorId, actorId)) {
    return false
  }
  const entry: InfluenceEntry = {
    postId: post.id,
    authorId: post.authorId,
    actorId,
    action,
    points: INFLUENCE_POINTS[action],
    createdAt: new Date().toISOString(),
  }
  return (await insertEntries(db, [entry])) > 0
}

/** 发布博客本身记一笔收益（作者对自己、每篇一次） */
export async function recordPublishInfluence(
  db: Db,
  post: { id: string; authorId: string },
): Promise<boolean> {
  return recordInfluence(db, post, post.authorId, 'publish')
}

export type PostEarningsBreakdown = Record<InfluenceAction, number> & { total: number }

const EMPTY_ACTIONS: Record<InfluenceAction, number> = {
  publish: 0,
  read: 0,
  like: 0,
  share: 0,
  comment: 0,
  endorse: 0,
}

export async function postEarningsBreakdown(db: Db, authorId: string): Promise<PostEarningsBreakdown> {
  const rows = await db
    .collection<InfluenceEntry>(INFLUENCE_LEDGER)
    .aggregate<{ _id: InfluenceAction; total: number }>([
      { $match: { authorId } },
      { $group: { _id: '$action', total: { $sum: '$points' } } },
    ])
    .toArray()
  const actions = { ...EMPTY_ACTIONS }
  let total = 0
  for (const row of rows) {
    if (!(row._id in actions)) continue
    actions[row._id] = row.total
    total += row.total
  }
  return { ...actions, total }
}

export async function postEarningsOf(db: Db, authorId: string): Promise<number> {
  return (await postEarningsBreakdown(db, authorId)).total
}

export async function earningsByPost(db: Db, postIds: string[]): Promise<Map<string, number>> {
  if (!postIds.length) return new Map()
  const rows = await db
    .collection<InfluenceEntry>(INFLUENCE_LEDGER)
    .aggregate<{ _id: string; total: number }>([
      { $match: { postId: { $in: [...new Set(postIds)] } } },
      { $group: { _id: '$postId', total: { $sum: '$points' } } },
    ])
    .toArray()
  return new Map(rows.map((row) => [row._id, row.total]))
}

/** 一个互动只分配一次。按发生时有效的事件平分，同一组的余数按事件 ID 稳定分配。 */
export async function topicInfluenceOf(db: Db, eventIds: string[]): Promise<Map<string, number>> {
  const totals = new Map<string, number>()
  if (!eventIds.length) return totals
  type Link = {
    eventId: string; postId: string; reportedAt?: string; inactiveAt?: string
    pauses?: { start: string; end: string }[]
  }
  const evidence = db.collection<Link>('event_evidence')
  const postIds = await evidence.distinct('postId', { eventId: { $in: eventIds } })
  if (!postIds.length) return totals
  // 必须读取同文的全部关联，单独查询一个事件和整页查询的结果才相同。
  const links = new Map<string, Link[]>()
  const rows = evidence.find({ postId: { $in: postIds } },
    { projection: { postId: 1, eventId: 1, reportedAt: 1, inactiveAt: 1, pauses: 1 } })
  for await (const row of rows) {
    const list = links.get(row.postId) ?? []
    list.push(row)
    links.set(row.postId, list)
  }
  const wanted = new Set(eventIds)
  const add = (id: string, points: number) => {
    if (wanted.has(id)) totals.set(id, (totals.get(id) ?? 0) + points)
  }
  const simple: string[] = []
  const timed: string[] = []
  for (const [postId, group] of links) {
    const only = group[0]!
    if (group.length === 1 && !only.reportedAt && !only.inactiveAt && !only.pauses?.length) simple.push(postId)
    else timed.push(postId)
  }
  for (const [postId, points] of await earningsByPost(db, simple)) add(links.get(postId)![0]!.eventId, points)
  if (!timed.length) return totals
  const pools = new Map<string, { ids: string[]; points: number }>()
  const entries = db.collection<InfluenceEntry>(INFLUENCE_LEDGER).find({ postId: { $in: timed } },
    { projection: { postId: 1, points: 1, createdAt: 1 } })
  for await (const { postId, points, createdAt: at } of entries) {
    const ids = links.get(postId)!.filter(link => !at || (
      (!link.reportedAt || at >= link.reportedAt) &&
      (!link.inactiveAt || at < link.inactiveAt) &&
      !link.pauses?.some(pause => at >= pause.start && at < pause.end)
    )).map(link => link.eventId).sort()
    if (!ids.length) continue
    const key = JSON.stringify([postId, ids])
    const pool = pools.get(key) ?? { ids, points: 0 }
    pool.points += points
    pools.set(key, pool)
  }
  for (const { ids, points } of pools.values()) ids.forEach((id, i) => {
    add(id, Math.floor(points / ids.length) + Number(i < points % ids.length))
  })
  return totals
}

/** 与个人主页共用影响力口径。整页只按作者批量读取，不逐帖请求。 */
export async function authoritiesByUser(db: Db, userIds: string[]): Promise<Map<string, number>> {
  const ids = [...new Set(userIds.filter(Boolean))]
  const totals = new Map(ids.map(id => [id, 0]))
  if (!ids.length) return totals
  type Total = { _id: string; points: number }
  const [posts, tasks, gifts, events] = await Promise.all([
    db.collection(INFLUENCE_LEDGER).aggregate<Total>([
      { $match: { authorId: { $in: ids }, action: { $in: Object.keys(INFLUENCE_POINTS) } } },
      { $group: { _id: '$authorId', points: { $sum: '$points' } } },
    ]).toArray(),
    db.collection('career_task_claims').aggregate<Total>([
      { $match: { userId: { $in: ids } } },
      { $group: { _id: '$userId', points: { $sum: '$reward' } } },
    ]).toArray(),
    db.collection('reward_codes').aggregate<Total>([
      { $match: { redeemedBy: { $in: ids } } },
      { $group: { _id: '$redeemedBy', points: { $sum: '$influence' } } },
    ]).toArray(),
    db.collection<{ id: string; starOwnerId: string }>('industry_events')
      .find({ starOwnerId: { $in: ids }, deletedAt: { $exists: false } }, { projection: { id: 1, starOwnerId: 1 } })
      .toArray(),
  ])
  for (const { _id, points } of [...posts, ...tasks, ...gifts]) totals.set(_id, (totals.get(_id) ?? 0) + points)
  const topics = await topicInfluenceOf(db, events.map(event => event.id))
  for (const { id, starOwnerId } of events) {
    const dividend = starDividendOf(topics.get(id) ?? 0)
    totals.set(starOwnerId, (totals.get(starOwnerId) ?? 0) + dividend)
  }
  return totals
}

type SourceRow = { postId: string; actorId: string; action: InfluenceAction; createdAt: string }

function isoOf(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value) return value
  if (value instanceof Date) return value.toISOString()
  return fallback
}

/** 从已有的阅读、点赞、评论、分享、背书记录回算博客收益；重复执行不会重复记账 */
export async function backfillInfluence(db: Db): Promise<number> {
  const now = new Date().toISOString()
  const read = async (collection: string, filter: object, actorField: string, action: InfluenceAction) => {
    const rows = await db
      .collection(collection)
      .find(filter)
      .project<Record<string, unknown>>({ _id: 0, postId: 1, [actorField]: 1, createdAt: 1 })
      .toArray()
    return rows.map((row) => ({
      postId: String(row.postId ?? ''),
      actorId: String(row[actorField] ?? ''),
      action,
      createdAt: isoOf(row.createdAt, now),
    }))
  }
  const careerRows = await db
    .collection<{ userId: string; type: string; postId: string; createdAt?: unknown }>('career_events')
    .find({ type: { $in: ['read', 'like', 'comment', 'share'] } })
    .project<{ userId: string; type: InfluenceAction; postId: string; createdAt?: unknown }>({ _id: 0, userId: 1, type: 1, postId: 1, createdAt: 1 })
    .toArray()
  const sources: SourceRow[] = [
    ...(await read('post_views', { userId: { $type: 'string' } }, 'userId', 'read')),
    ...(await read('post_likes', {}, 'userId', 'like')),
    ...(await read('post_comments', {}, 'authorId', 'comment')),
    ...(await read('post_endorsements', {}, 'userId', 'endorse')),
    ...careerRows.map((row) => ({ postId: row.postId, actorId: row.userId, action: row.type, createdAt: isoOf(row.createdAt, now) })),
  ].filter((row) => row.postId && row.actorId)

  const posts = await db
    .collection<{ id: string; authorId: string; kind?: string }>('posts')
    .find({ id: { $in: [...new Set(sources.map((row) => row.postId))] } })
    .project<{ id: string; authorId: string; kind?: string }>({ _id: 0, id: 1, authorId: 1, kind: 1 })
    .toArray()
  const postById = new Map(posts.filter((p) => p.kind !== 'find_people').map((p) => [p.id, p]))
  const accounts = await loadAccounts(db, [...posts.map((p) => p.authorId), ...sources.map((row) => row.actorId)])

  const earliest = new Map<string, InfluenceEntry>()
  for (const row of sources) {
    const post = postById.get(row.postId)
    if (!post || !countable(accounts, post.authorId, row.actorId)) continue
    const key = `${row.postId}|${row.actorId}|${row.action}`
    const prev = earliest.get(key)
    if (prev && prev.createdAt <= row.createdAt) continue
    earliest.set(key, {
      postId: row.postId,
      authorId: post.authorId,
      actorId: row.actorId,
      action: row.action,
      points: INFLUENCE_POINTS[row.action],
      createdAt: row.createdAt,
    })
  }
  const entries = [...earliest.values()]
  let inserted = 0
  for (let i = 0; i < entries.length; i += 500) inserted += await insertEntries(db, entries.slice(i, i + 500))
  return inserted
}

/** 历史博客补记发布收益；可重试，幂等 */
async function backfillPublishInfluence(db: Db): Promise<number> {
  const posts = await db
    .collection<{ id: string; authorId: string; kind?: string; createdAt?: string }>('posts')
    .find({
      deletedAt: { $exists: false },
      kind: { $nin: ['find_people', 'game'] },
      authorId: { $type: 'string' },
    })
    .project<{ id: string; authorId: string; createdAt?: string }>({ _id: 0, id: 1, authorId: 1, createdAt: 1 })
    .toArray()
  const now = new Date().toISOString()
  const entries: InfluenceEntry[] = posts
    .filter((p) => p.id && p.authorId)
    .map((p) => ({
      postId: p.id,
      authorId: p.authorId,
      actorId: p.authorId,
      action: 'publish' as const,
      points: INFLUENCE_POINTS.publish,
      createdAt: isoOf(p.createdAt, now),
    }))
  let inserted = 0
  for (let i = 0; i < entries.length; i += 500) inserted += await insertEntries(db, entries.slice(i, i + 500))
  return inserted
}

export async function ensureInfluenceLedger(db: Db): Promise<void> {
  const ledger = db.collection(INFLUENCE_LEDGER)
  await ledger.createIndex({ postId: 1, actorId: 1, action: 1 }, { unique: true })
  await ledger.createIndex({ authorId: 1 })
  const migrations = db.collection<{ _id: string; completedAt: Date }>('schema_migrations')
  if (!(await migrations.findOne({ _id: migrationId }))) {
    await backfillInfluence(db)
    await migrations.updateOne({ _id: migrationId }, { $setOnInsert: { completedAt: new Date() } }, { upsert: true })
  }
  if (!(await migrations.findOne({ _id: publishMigrationId }))) {
    await backfillPublishInfluence(db)
    await migrations.updateOne(
      { _id: publishMigrationId },
      { $setOnInsert: { completedAt: new Date() } },
      { upsert: true },
    )
  }
}
