import { getDb, mongoEnabled } from '@server/db/mongo'
import { resolveNewsConfig } from '@server/llm/config'
import type { UserCardDoc } from '@server/profile/cardRepository'
import { createPost } from '@server/social/posts'
import { TAG_CATEGORIES } from '@/data/presetTags'
import type { PostTagRef } from '@/types/post'
import { getPersonaDigest, industryOf } from './digest'

const TZ = 'Asia/Shanghai'
const TICK_MS = 5 * 60 * 1000
const LOCK_TTL_MS = 10 * 60 * 1000
/** 每个 AI 人设每天一篇；时段默认 9:00–21:00（北京时间），避免半夜发 */
const DEFAULT_WINDOW_START = 9
const DEFAULT_WINDOW_HOURS = 12
const MAX_PERSONAS_PER_TICK = 200
/**
 * 每天最多发多少篇：人设会随检索不断新增，不设上限会每天发出成百上千篇、
 * 搜索费用也失控。按「好友数 + 粉丝数」取最活跃的一批。
 */
const DEFAULT_DAILY_MAX = 20

export type DigestTickResult = {
  skipped?: string
  posted: number
  alreadyPosted: number
  notDue: number
  noNews: number
  errors: number
  force?: boolean
}

type DigestDoc = {
  personaId: string
  dateKey: string
  slotMinute: number
  postId: string
  createdAt: string
}

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** 北京时间下的日期与当天已过的分钟数 */
export function shanghaiNow(now = new Date()): { dateKey: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  const hour = Number(get('hour')) % 24
  return {
    dateKey: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: hour * 60 + Number(get('minute')),
  }
}

function windowConfig(): { start: number; span: number } {
  const raw = (process.env.DAILY_DIGEST_WINDOW || '').trim()
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(raw)
  if (m) {
    const start = Math.min(23, Math.max(0, Number(m[1])))
    const end = Math.min(24, Math.max(start + 1, Number(m[2])))
    return { start, span: (end - start) * 60 }
  }
  return { start: DEFAULT_WINDOW_START, span: DEFAULT_WINDOW_HOURS * 60 }
}

/** 同一个人设在同一天的时间点固定，看起来随机，又不会重复发 */
export function slotMinuteFor(id: string, dateKey: string): number {
  const { start, span } = windowConfig()
  return start * 60 + (hash(`${id}:${dateKey}`) % span)
}

async function acquireLock(key: string): Promise<boolean> {
  const db = await getDb()
  try {
    await db.collection('jobs').insertOne({
      _id: key as unknown as never,
      expiresAt: new Date(Date.now() + LOCK_TTL_MS),
    })
    return true
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return false
    throw e
  }
}

async function releaseLock(key: string): Promise<void> {
  const db = await getDb()
  await db.collection('jobs').deleteOne({ _id: key as unknown as never }).catch(() => {})
}

/** 人设博客带上自己的行业标签，便于在发现页按标签检索 */
function digestTags(card: UserCardDoc): PostTagRef[] {
  const out: PostTagRef[] = []
  for (const category of TAG_CATEGORIES) {
    for (const tag of card.tagGroups?.[category] ?? []) {
      out.push({ category, tag })
      if (out.length >= 3) return out
    }
  }
  return out
}

function dailyMax(): number {
  const n = Number(process.env.DAILY_DIGEST_MAX)
  return Number.isFinite(n) && n > 0 ? Math.min(200, Math.floor(n)) : DEFAULT_DAILY_MAX
}

/** 按好友数 + 粉丝数排序，取最活跃的人设；没有互动的人设不参与，避免刷屏和浪费搜索额度 */
async function loadPersonas(): Promise<UserCardDoc[]> {
  const db = await getDb()
  const cards = await db
    .collection<UserCardDoc>('user_cards')
    .find({ isAiPersona: true })
    .limit(MAX_PERSONAS_PER_TICK)
    .toArray()
  if (!cards.length) return []
  const ids = cards.map((c) => c.userId)

  const [connRows, followRows] = await Promise.all([
    db
      .collection('connections')
      .aggregate<{ _id: string; n: number }>([
        { $match: { $or: [{ userLow: { $in: ids } }, { userHigh: { $in: ids } }] } },
        {
          $project: {
            p: { $cond: [{ $in: ['$userLow', ids] }, '$userLow', '$userHigh'] },
          },
        },
        { $group: { _id: '$p', n: { $sum: 1 } } },
      ])
      .toArray(),
    db
      .collection('follows')
      .aggregate<{ _id: string; n: number }>([
        { $match: { followeeId: { $in: ids } } },
        { $group: { _id: '$followeeId', n: { $sum: 1 } } },
      ])
      .toArray(),
  ])

  const score = new Map<string, number>()
  for (const r of connRows) score.set(r._id, (score.get(r._id) ?? 0) + r.n)
  for (const r of followRows) score.set(r._id, (score.get(r._id) ?? 0) + r.n * 2)

  return cards
    .map((card) => ({ card, s: score.get(card.userId) ?? 0 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, dailyMax())
    .map((x) => x.card)
}

/**
 * 跑一次：挑出「今天的时间点已到、且今天还没发」的人设，各发一篇行业日报博客。
 * force=true 时忽略时间点（仍保证每人设每天一篇），用于本地验证和手动补发。
 */
export async function runDailyDigestTick(opts: { force?: boolean; dryRun?: boolean } = {}): Promise<DigestTickResult> {
  const stats: DigestTickResult = {
    posted: 0,
    alreadyPosted: 0,
    notDue: 0,
    noNews: 0,
    errors: 0,
    force: opts.force,
  }
  if (!mongoEnabled()) return { ...stats, skipped: 'no-mongo' }
  if (resolveNewsConfig().provider === 'off') return { ...stats, skipped: 'news-off' }

  const { dateKey, minutes } = shanghaiNow()
  const lockKey = `daily-digest:${dateKey}`
  if (!(await acquireLock(lockKey))) return { ...stats, skipped: 'locked' }

  try {
    const db = await getDb()
    const digests = db.collection<DigestDoc>('persona_digests')
    const personas = await loadPersonas()

    for (const card of personas) {
      try {
        const slot = slotMinuteFor(card.userId, dateKey)
        if (!opts.force && minutes < slot) {
          stats.notDue += 1
          continue
        }
        if (await digests.findOne({ personaId: card.userId, dateKey })) {
          stats.alreadyPosted += 1
          continue
        }

        const digest = await getPersonaDigest(card, dateKey)
        if (!digest) {
          stats.noNews += 1
          continue
        }
        if (opts.dryRun) {
          stats.posted += 1
          continue
        }

        // 先占位：唯一索引保证同一个人设同一天只会有一篇
        try {
          await digests.insertOne({
            personaId: card.userId,
            dateKey,
            slotMinute: slot,
            postId: '',
            createdAt: new Date().toISOString(),
          })
        } catch (e) {
          if ((e as { code?: number }).code === 11000) {
            stats.alreadyPosted += 1
            continue
          }
          throw e
        }

        try {
          const post = await createPost(
            card.userId,
            {
              type: 'note',
              visibility: 'public',
              title: digest.title,
              body: digest.body,
              tags: digestTags(card),
            },
            { automation: { kind: 'persona_digest' } },
          )
          await digests.updateOne(
            { personaId: card.userId, dateKey },
            { $set: { postId: post.id } },
          )
          stats.posted += 1
        } catch (e) {
          await digests.deleteOne({ personaId: card.userId, dateKey }).catch(() => {})
          throw e
        }
      } catch (e) {
        stats.errors += 1
        console.warn('[digest] persona failed', card.userId, industryOf(card), e instanceof Error ? e.message : e)
      }
    }
    return stats
  } finally {
    await releaseLock(lockKey)
  }
}

let timer: NodeJS.Timeout | null = null

/** 进程内定时器：容器单实例部署时够用；多实例时靠 Mongo 锁与每日唯一索引兜底 */
export function startDigestScheduler(): void {
  if (timer) return
  if (process.env.DAILY_DIGEST_ENABLED === 'false') return
  if (!mongoEnabled() || resolveNewsConfig().provider === 'off') {
    console.warn('[digest] scheduler not started: mongo or news provider unavailable')
    return
  }
  const run = () => {
    void runDailyDigestTick().catch((e) => console.warn('[digest] tick failed', e))
  }
  // 启动后 45 秒先跑一次，之后每 5 分钟检查
  setTimeout(run, 45_000)
  timer = setInterval(run, TICK_MS)
  console.log('[digest] scheduler started, tick every 5min')
}
