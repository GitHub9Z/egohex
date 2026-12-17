import { randomUUID } from 'node:crypto'
import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { getUserCardsByIds } from '@server/profile/cardRepository'
import type { GameType } from '@/types/post'

const HOUR = 3_600_000
export const GAME_CONTEST_HOURS = 24

/** 历史数据里可能还有 refunded；新比赛结束后统一为 settled */
export type ContestStatus = 'open' | 'settled' | 'refunded'
export type GameContestDoc = {
  id: string
  postId: string
  organizerId: string
  gameType: GameType
  startsAt: string
  endsAt: string
  status: ContestStatus
  winnerId?: string
  settledAt?: string
}
export type GameEntryDoc = {
  id: string
  contestId: string
  postId: string
  userId: string
  attempts: number
  solvedAt?: string
  joinedAt: string
}
export type RankRow = { userId: string; name: string; attempts: number; solvedAt: string; rank: number }
export type ContestView = {
  status: ContestStatus
  startsAt: string
  endsAt: string
  players: number
  isOrganizer: boolean
  myEntry: { attempts: number; solved: boolean; rank?: number } | null
  rankings: RankRow[]
  winner: { userId: string; name: string; attempts: number } | null
}

export async function createGameContest(
  postId: string,
  organizerId: string,
  gameType: GameType,
  startsAt = new Date().toISOString(),
) {
  const db = await getDb()
  const doc: GameContestDoc = {
    id: randomUUID(),
    postId,
    organizerId,
    gameType,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + GAME_CONTEST_HOURS * HOUR).toISOString(),
    status: 'open',
  }
  await db.collection<GameContestDoc>('game_contests').insertOne(doc)
  return doc
}

export async function getContestDoc(postId: string): Promise<GameContestDoc | null> {
  const db = await getDb()
  return db.collection<GameContestDoc>('game_contests').findOne({ postId })
}

async function entriesOf(contestId: string): Promise<GameEntryDoc[]> {
  const db = await getDb()
  return db.collection<GameEntryDoc>('game_entries').find({ contestId }).toArray()
}

function solvedRank(entries: GameEntryDoc[]): GameEntryDoc[] {
  return entries
    .filter((e) => e.solvedAt)
    .sort((a, b) => a.attempts - b.attempts || (a.solvedAt ?? '').localeCompare(b.solvedAt ?? ''))
}

async function namesFor(ids: string[]): Promise<Map<string, string>> {
  const cards = await getUserCardsByIds(ids)
  return new Map(ids.map((id) => [id, cards.get(id)?.displayName?.trim() || '玩家']))
}

export async function settleContestIfNeeded(contest: GameContestDoc): Promise<GameContestDoc> {
  if (contest.status !== 'open' || Date.now() < Date.parse(contest.endsAt)) return contest
  const winnerEntry = solvedRank(await entriesOf(contest.id))[0]
  const db = await getDb()
  const claimed = await db.collection<GameContestDoc>('game_contests').findOneAndUpdate(
    { id: contest.id, status: 'open' },
    {
      $set: {
        status: 'settled',
        settledAt: new Date().toISOString(),
        ...(winnerEntry ? { winnerId: winnerEntry.userId } : {}),
      },
    },
    { returnDocument: 'after' },
  )
  return claimed ?? (await getContestDoc(contest.postId)) ?? contest
}

export async function contestView(postId: string, viewerId: string | null): Promise<ContestView | null> {
  const doc = await getContestDoc(postId)
  if (!doc) return null
  const contest = await settleContestIfNeeded(doc)
  const entries = await entriesOf(contest.id)
  const solved = solvedRank(entries)
  const rankMap = new Map(solved.map((e, i) => [e.userId, i + 1]))
  const ids = [...new Set([...entries.map((e) => e.userId), ...(contest.winnerId ? [contest.winnerId] : [])])]
  const names = await namesFor(ids)
  const myEntry = viewerId ? entries.find((e) => e.userId === viewerId) : undefined
  return {
    status: contest.status,
    startsAt: contest.startsAt,
    endsAt: contest.endsAt,
    players: entries.length,
    isOrganizer: Boolean(viewerId && viewerId === contest.organizerId),
    myEntry: myEntry
      ? { attempts: myEntry.attempts, solved: Boolean(myEntry.solvedAt), ...(rankMap.get(myEntry.userId) ? { rank: rankMap.get(myEntry.userId) } : {}) }
      : null,
    rankings: solved.slice(0, 10).map((e, i) => ({
      userId: e.userId,
      name: names.get(e.userId) ?? '玩家',
      attempts: e.attempts,
      solvedAt: e.solvedAt!,
      rank: i + 1,
    })),
    winner: contest.winnerId
      ? {
          userId: contest.winnerId,
          name: names.get(contest.winnerId) ?? '玩家',
          attempts: solved.find((e) => e.userId === contest.winnerId)?.attempts ?? 0,
        }
      : null,
  }
}

async function addEntry(contest: GameContestDoc, userId: string): Promise<GameEntryDoc> {
  const db = await getDb()
  const row: GameEntryDoc = {
    id: randomUUID(),
    contestId: contest.id,
    postId: contest.postId,
    userId,
    attempts: 0,
    joinedAt: new Date().toISOString(),
  }
  try {
    await db.collection<GameEntryDoc>('game_entries').insertOne(row)
  } catch (e) {
    if ((e as { code?: number }).code !== 11000) throw e
  }
  return row
}

export async function joinContest(postId: string, userId: string): Promise<ContestView | null> {
  const doc = await getContestDoc(postId)
  if (!doc) return null
  const contest = await settleContestIfNeeded(doc)
  if (contest.status !== 'open' || Date.now() >= Date.parse(contest.endsAt)) fail(409, '本局已经结束')
  if (contest.organizerId === userId) fail(400, '组织者不能参加自己的比赛')
  const db = await getDb()
  const existing = await db.collection<GameEntryDoc>('game_entries').findOne({ contestId: contest.id, userId })
  if (!existing) await addEntry(contest, userId)
  return contestView(postId, userId)
}

/** 每次提问/猜词计一次；没有参赛记录时自动建一条 */
export async function recordAttempt(postId: string, viewerId: string | null): Promise<void> {
  const doc = await getContestDoc(postId)
  if (!doc) return
  if (!viewerId) fail(401, '登录后参加比赛')
  const contest = await settleContestIfNeeded(doc)
  if (contest.status !== 'open') fail(409, '本局已经结束')
  const db = await getDb()
  const entries = db.collection<GameEntryDoc>('game_entries')
  const entry = await entries.findOne({ contestId: contest.id, userId: viewerId })
  if (!entry) {
    const fresh = await addEntry(contest, viewerId)
    await entries.updateOne({ id: fresh.id }, { $inc: { attempts: 1 } })
    return
  }
  await entries.updateOne({ id: entry.id }, { $inc: { attempts: 1 } })
}

export async function markSolved(postId: string, viewerId: string | null): Promise<void> {
  if (!viewerId) return
  const doc = await getContestDoc(postId)
  if (!doc) return
  const db = await getDb()
  await db
    .collection<GameEntryDoc>('game_entries')
    .updateOne(
      { contestId: doc.id, userId: viewerId, solvedAt: { $exists: false } },
      { $set: { solvedAt: new Date().toISOString() } },
    )
}
