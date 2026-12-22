import { mapIncome } from './mapRecords'
import { redeemedGifts } from './cdk'
import { interestView } from './interest'
import { reserve, complete, chestStage, type TaskLedger } from './tasks'
import { atlasIndustries } from '@/lib/industryAtlas'
import { profileReady, introGrant } from './intro'
import type { UserCardDoc } from '@server/profile/cardRepository'
import { hasUserTask } from '@server/automation/tasks'
import { authoritiesByUser } from '@server/influence/ledger'
import { getDb } from '@server/db/mongo'
import { loadIndustryAtlas } from '@server/network/industryAtlas'
import {
  DAILY,
  reward,
  weekOf,
  totalGrants,
  type DailyGrants,
  type IntroGrants,
  DAILY_COMMENT,
  DAILY_POST,
  STAR_STAGES,
  WEEKLY_REWARD,
  ACHIEVEMENTS,
  achievementTask,
  type WeeklyGrant,
  type StarProgress,
} from '@/lib/starRewards'
import type { PostDoc } from '@/types/post'
import type { CommentDoc } from '@server/social/posts/store'

type ProgressDoc = TaskLedger & {
  _id: string
  industries?: string[]
  weeks?: Record<string, WeeklyGrant>
  stages?: Record<string, number>
  runDays?: Record<string, number>
  intro?: IntroGrants
  missions?: Record<string, DailyGrants>
  days?: Record<string, 'post' | 'comment'>
}

const projection = {
  mapBests: 0,
  recordShares: 0,
  interestEntries: 0,
  flights: 0,
  slotEntries: 0,
  vault: 0,
  treasureEntries: 0,
  collected: 0,
  run: 0,
  notices: 0,
}
async function records() {
  return (await getDb()).collection<ProgressDoc>('star_progress')
}

export function today(now: Date) {
  const date = new Date(+now + 8 * 3600000).toISOString().slice(0, 10)
  const start = +new Date(date + 'T00:00:00+08:00')
  return {
    date,
    range: { $gte: new Date(start).toISOString(), $lt: new Date(start + 86400000).toISOString() },
  }
}

// Only server-selected leaf IDs enter the ledger. Removing a contact changes
// the live atlas but never removes a credit or makes it claimable a second time.
async function syncIndustries(userId: string, ids: string[]) {
  const col = await records()
  let row = await col.findOne({ _id: userId }, { projection })
  if (ids.some((id) => !row?.industries?.includes(id))) {
    row = await col.findOneAndUpdate(
      { _id: userId },
      [
        {
          $set: {
            industries: { $setUnion: [{ $ifNull: ['$industries', []] }, ids] },
            ...Object.assign(
              {},
              ...ids
                .filter((id) => !row?.industries?.includes(id))
                .map((id) =>
                  reserve(
                    {
                      ...reward('career', 1, '', id),
                      title: '点亮 · ' + (atlasIndustries.find((i) => i.industryId === id)?.name ?? id),
                    },
                    { $not: [{ $in: [id, { $ifNull: ['$industries', []] }] }] },
                  ),
                ),
            ),
          },
        },
      ],
      { upsert: true, projection, returnDocument: 'after' },
    )
  }
  const count = row?.industries?.length ?? 0
  for (const stage of STAR_STAGES) {
    const key = 'stages.' + stage.count
    if (count >= stage.count && row?.stages?.[stage.count] == null) {
      await col.updateOne({ _id: userId, [key]: { $exists: false } }, [
        { $set: complete(key, reward('stage', stage.reward, '', String(stage.count))) },
      ])
      row = await col.findOne({ _id: userId }, { projection })
    }
  }
  return row
}

// Old connections also count toward unlocks, with rewards available to claim.
export async function rewardedAtlas(userId: string, summary = false) {
  const atlas = await loadIndustryAtlas(userId, summary)
  const row = await syncIndustries(userId, atlas.unlocked)
  return { ...atlas, lifetime: row?.industries?.length ?? 0 }
}

export async function awardConnection(a: string, b: string) {
  // A transient accounting failure must not roll back an accepted friendship.
  // The next atlas or wallet read reconciles any missing awards.
  await Promise.all([a, b].map((id) => rewardedAtlas(id, true))).catch((e) =>
    console.error('[star] connection', e),
  )
}

function words(text: string, minimum: number) {
  const chars =
    text
      .replace(/<[^>]*>|https?:\/\/\S+|&[a-z]+;/gi, '')
      .toLowerCase()
      .match(/[\p{L}\p{N}]/gu) ?? []
  return chars.length >= minimum && new Set(chars).size >= 8 ? chars.join('') : ''
}

async function dailyEvidence(userId: string, range: ReturnType<typeof today>['range']) {
  const db = await getDb()
  const active = { authorId: userId, createdAt: range, deletedAt: { $exists: false } }
  const blog = {
    type: 'note' as const,
    $or: [{ kind: 'blog' as const }, { kind: { $exists: false } }],
    visibility: 'public' as const,
    repostOf: { $exists: false },
  }
  const posts = db.collection<PostDoc>('posts')
  const notes = await posts
    .find({ ...active, ...blog, automation: { $exists: false } }, { projection: { body: 1, similarity: 1 } })
    .toArray()
  const post = notes.some((p) => (p.similarity?.score ?? 0) < 0.92 && words(p.body, DAILY_POST))
  const replies = await db
    .collection<CommentDoc>('post_comments')
    .find(active, { projection: { body: 1, postId: 1 } })
    .toArray()
  const valid = replies
    .map((r) => ({ id: r.postId, text: words(r.body, DAILY_COMMENT) }))
    .filter((r) => r.text)
  if (!valid.length) return { post, comments: 0 }
  const targets = await posts
    .find(
      {
        ...blog,
        authorId: { $ne: userId },
        deletedAt: { $exists: false },
        id: { $in: valid.map((r) => r.id) },
      },
      { projection: { id: 1, authorId: 1 } },
    )
    .toArray()
  const authors = new Map(targets.map((p) => [p.id, p.authorId]))
  const entries = valid.filter((r) => authors.has(r.id))
  const done =
    new Set(entries.map((r) => authors.get(r.id))).size >= 2 && new Set(entries.map((r) => r.text)).size >= 2
  return { post, comments: done ? 2 : entries.length ? 1 : 0 }
}

// Frozen amounts make retries harmless and preserve earlier reward schedules.
async function syncIntro(userId: string, prior: ProgressDoc | null) {
  if (prior?.intro?.profile && prior.intro.automation) return prior
  const db = await getDb()
  const [card, task] = await Promise.all([
    prior?.intro?.profile
      ? null
      : db
          .collection<UserCardDoc>('user_cards')
          .findOne(
            { userId },
            { projection: { displayName: 1, bio: 1, country: 1, province: 1, location: 1 } },
          ),
    prior?.intro?.automation ? false : hasUserTask(userId),
  ])
  const fields = {
    ...(profileReady(card) ? introGrant('profile') : {}),
    ...(task ? introGrant('automation') : {}),
  }
  if (!Object.keys(fields).length) return prior
  return (await records()).findOneAndUpdate({ _id: userId }, [{ $set: fields }], {
    upsert: true,
    projection,
    returnDocument: 'after',
  })
}

async function syncDaily(userId: string, now: Date, prior?: ProgressDoc | null) {
  const { date, range } = today(now)
  const col = await records()
  let row = prior === undefined ? await col.findOne({ _id: userId }, { projection }) : prior
  const earned = row?.missions?.[date]
  let comments = 2
  if (!earned?.post || !earned.comment) {
    const evidence = await dailyEvidence(userId, range)
    comments = evidence.comments
    const fields: Record<string, unknown> = {}
    for (const key of ['post', 'comment'] as const) {
      if (earned?.[key] || !(key === 'post' ? evidence.post : comments === 2)) continue
      const field = 'missions.' + date + '.' + key
      const legacyPaid = row?.days?.[date] === key ? 1 : 0
      Object.assign(fields, complete(field, reward(key, DAILY[key] - legacyPaid, date), DAILY[key]))
      const first = 'days.' + date
      fields[first] ??= { $ifNull: ['$' + first, key] }
    }
    if (Object.keys(fields).length) {
      row = await col.findOneAndUpdate({ _id: userId }, [{ $set: fields }, chestStage(date)], {
        upsert: true,
        projection,
        returnDocument: 'after',
      })
    }
  }
  if (
    row?.missions?.[date] &&
    Object.keys(row.missions[date]).length > Object.keys(row.chests?.[date] ?? {}).length
  ) {
    row = await col.findOneAndUpdate({ _id: userId }, [chestStage(date)], {
      projection,
      returnDocument: 'after',
    })
  }
  const grants = row?.missions?.[date] ?? {}
  // days used to pay one coin. Count it only when the same task hasn't
  // been credited at the new rate on that date, including upgrade day.
  const legacy = Object.entries(row?.days ?? {}).filter(([d, key]) => !row?.missions?.[d]?.[key]).length
  return {
    row,
    date,
    grants,
    intro: row?.intro ?? {},
    today: row?.days?.[date] ?? null,
    comments: grants.comment ? 2 : comments,
    daily: Object.values(row?.missions ?? {}).reduce((n, g) => n + totalGrants(g), legacy),
  }
}

// Historical weekly grants retain their original amounts. From now on the
// weekly activity task is fixed and independent of the passive balance.
async function weekly(userId: string, date: string, row: ProgressDoc | null) {
  const week = weekOf(date)
  let weeks = row?.weeks ?? {}
  if (!weeks[week] && Object.keys(row?.days ?? {}).some((key) => key >= week && key <= date)) {
    const field = 'weeks.' + week
    const saved = await (
      await records()
    ).findOneAndUpdate(
      { _id: userId },
      [{ $set: complete(field, reward('week', WEEKLY_REWARD, week), { amount: WEEKLY_REWARD }) }],
      { returnDocument: 'after', projection: { weeks: 1, ['pending.week_' + week]: 1 } },
    )
    weeks = saved?.weeks ?? weeks
    if (row && saved?.pending?.['week_' + week]) {
      row.pending ??= {}
      row.pending['week_' + week] = saved.pending['week_' + week]
    }
  }
  return {
    amount: weeks[week]?.amount ?? WEEKLY_REWARD,
    earned: !!weeks[week],
    total: Object.values(weeks).reduce((sum, r) => sum + r.amount, 0),
  }
}

// The server records a successful invite, not a click or a copied link.
// Removing and inviting the same peer again cannot advance the counter.
export async function awardInvite(userId: string, peerId: string) {
  if (!peerId || userId === peerId) return
  const col = await records()
  await col.updateOne({ _id: userId }, { $addToSet: { invitedPeers: peerId } }, { upsert: true })
  await syncAchievements(userId, await col.findOne({ _id: userId }, { projection }))
}

async function syncAchievements(userId: string, row: ProgressDoc | null) {
  const days = Object.values(row?.missions ?? {})
  const stats = {
    best: row?.runBest ?? 0,
    posts: days.filter((day) => day.post).length,
    comments: days.filter((day) => day.comment).length,
    invites: row?.invitedPeers?.length ?? 0,
  }
  const fields: Record<string, unknown> = {}
  for (const item of ACHIEVEMENTS) {
    if (stats[item.metric] >= item.goal && !row?.achievements?.[item.id])
      Object.assign(fields, complete('achievements.' + item.id, achievementTask(item)))
  }
  if (Object.keys(fields).length) {
    row = await (
      await records()
    ).findOneAndUpdate({ _id: userId }, [{ $set: fields }], { projection, returnDocument: 'after' })
  }
  return { row, stats }
}

export async function awardDaily(userId: string, now = new Date()) {
  try {
    const task = await syncDaily(userId, now)
    if (task.today) {
      await weekly(userId, task.date, task.row)
      await syncAchievements(userId, task.row)
    }
  } catch (e) {
    console.error('[star] daily', e)
  }
}

export async function starProgress(
  userId: string,
  now = new Date(),
  influence?: number,
): Promise<StarProgress & { careers: string[] }> {
  const [atlas, income, gifts] = await Promise.all([
    loadIndustryAtlas(userId, true),
    mapIncome(userId),
    getDb().then((db) => redeemedGifts(db, userId)),
  ])
  const prior = await syncIndustries(userId, atlas.unlocked)
  const { row: synced, ...daily } = await syncDaily(userId, now, await syncIntro(userId, prior))
  const week = weekOf(daily.date)
  const summary = await weekly(userId, daily.date, synced)
  const { row, stats } = await syncAchievements(userId, synced)
  const authority = influence ?? (await authoritiesByUser(await getDb(), [userId])).get(userId) ?? 0
  const interest = await interestView(userId, authority, now, row?.interest)
  // Add whole-spark slot prizes to flight earnings before converting ledger units.
  const prizes = Object.values(row?.runDays ?? {}).reduce((sum, amount) => sum + amount, 0)
  return {
    week,
    pending: Object.values(row?.pending ?? {}),
    chests: Object.keys(row?.chests?.[daily.date] ?? {}).map(Number),
    chestTotal: Object.values(row?.chests ?? {}).reduce(
      (n, d) => n + Object.values(d).reduce((s, v) => s + v, 0),
      0,
    ),
    industries: row?.industries?.length ?? 0,
    careers: row?.industries ?? [],
    milestones: Object.values(row?.stages ?? {}).reduce((sum, amount) => sum + amount, 0),
    mapIncome: income,
    runTotal: ((row?.runUnits ?? 0) + prizes * 10000) / 10000,
    treasureTotal: (row?.treasureUnits ?? 0) / 10000,
    runToday: row?.runDays?.[daily.date] ?? null,
    weekly: summary,
    interest,
    codeTotal: gifts.reduce((n, g) => n + g.sparks, 0),
    interestTotal: (row?.interestUnits ?? 0) / 10000,
    achievements: stats,
    achievementTotal: Object.values(row?.achievements ?? {}).reduce((sum, n) => sum + n, 0),
    ...daily,
  }
}
