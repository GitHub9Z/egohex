import { randomUUID } from 'node:crypto'
import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { appendPurchaseLedger, applyWalletDelta } from '@server/ecoin/wallet'
import { getUserCardsByIds } from '@server/profile/cardRepository'
import type { GameType } from '@/types/post'

const HOUR = 3_600_000
export const GAME_CONTEST_HOURS = 24
export const GAME_ESCROW_WALLET_ID = '__egohex_game_escrow__'

export type ContestStatus = 'open' | 'settled' | 'refunded'
export type GameContestDoc = {
  id: string
  postId: string
  organizerId: string
  gameType: GameType
  entryFee: number
  startsAt: string
  endsAt: string
  status: ContestStatus
  pot: number
  winnerId?: string
  winnerAmount?: number
  serviceFee?: number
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
  paid: boolean
}
export type RankRow = { userId: string; name: string; attempts: number; solvedAt: string; rank: number }
export type ContestView = {
  entryFee: number
  status: ContestStatus
  startsAt: string
  endsAt: string
  pot: number
  players: number
  isOrganizer: boolean
  myEntry: { attempts: number; solved: boolean; rank?: number } | null
  rankings: RankRow[]
  winner: { userId: string; name: string; attempts: number; amount: number } | null
}

function entryFeeOf(raw: unknown): number {
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.min(1000, Math.max(1, Math.round(n)))
}

export async function createGameContest(
  postId: string,
  organizerId: string,
  gameType: GameType,
  entryFeeRaw: unknown,
  startsAt = new Date().toISOString(),
) {
  const db = await getDb()
  const entryFee = entryFeeOf(entryFeeRaw)
  const doc: GameContestDoc = {
    id: randomUUID(),
    postId,
    organizerId,
    gameType,
    entryFee,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + GAME_CONTEST_HOURS * HOUR).toISOString(),
    status: 'open',
    pot: 0,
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
  const entries = await entriesOf(contest.id)
  const winnerEntry = solvedRank(entries)[0]
  const db = await getDb()
  const status: ContestStatus = winnerEntry ? 'settled' : 'refunded'
  const winnerAmount = winnerEntry ? Math.floor(contest.pot * 0.9) : 0
  const serviceFee = winnerEntry ? contest.pot - winnerAmount : 0
  const claimed = await db.collection<GameContestDoc>('game_contests').findOneAndUpdate(
    { id: contest.id, status: 'open' },
    {
      $set: {
        status,
        settledAt: new Date().toISOString(),
        ...(winnerEntry
          ? { winnerId: winnerEntry.userId, winnerAmount, serviceFee }
          : {}),
      },
    },
    { returnDocument: 'after' },
  )
  if (!claimed) return (await getContestDoc(contest.postId)) ?? contest

  try {
    if (winnerEntry && contest.pot > 0) {
      await applyWalletDelta(GAME_ESCROW_WALLET_ID, -contest.pot)
      await applyWalletDelta(winnerEntry.userId, winnerAmount)
      await applyWalletDelta(contest.organizerId, serviceFee)
      await appendPurchaseLedger([
        { purchaseId: contest.id, userId: winnerEntry.userId, amount: winnerAmount, role: 'game_winner', kind: 'game_prize' },
        { purchaseId: contest.id, userId: contest.organizerId, amount: serviceFee, role: 'game_organizer', kind: 'game_service_fee' },
      ])
    } else if (!winnerEntry && contest.entryFee > 0) {
      // 没人解出：退回所有已付费门票
      for (const e of entries.filter((x) => x.paid)) {
        await applyWalletDelta(GAME_ESCROW_WALLET_ID, -contest.entryFee)
        await applyWalletDelta(e.userId, contest.entryFee)
        await appendPurchaseLedger([
          { purchaseId: contest.id, userId: e.userId, amount: contest.entryFee, role: 'game_player', kind: 'game_refund' },
        ])
      }
    }
  } catch (e) {
    console.error('[game] settle payout failed', e)
    await db.collection<GameContestDoc>('game_contests').updateOne(
      { id: contest.id },
      { $set: { status: 'settled', settledAt: new Date().toISOString() } },
    )
  }
  return (await getContestDoc(contest.postId)) ?? claimed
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
    entryFee: contest.entryFee,
    status: contest.status,
    startsAt: contest.startsAt,
    endsAt: contest.endsAt,
    pot: contest.pot,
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
          amount: contest.winnerAmount ?? 0,
        }
      : null,
  }
}

async function addFreeEntry(contest: GameContestDoc, userId: string): Promise<GameEntryDoc> {
  const db = await getDb()
  const row: GameEntryDoc = {
    id: randomUUID(),
    contestId: contest.id,
    postId: contest.postId,
    userId,
    attempts: 0,
    joinedAt: new Date().toISOString(),
    paid: true,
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
  if (contest.organizerId === userId) fail(400, '组织者不能参加自己的奖池')
  const db = await getDb()
  const entries = db.collection<GameEntryDoc>('game_entries')
  const existing = await entries.findOne({ contestId: contest.id, userId })
  if (existing) return contestView(postId, userId)

  if (contest.entryFee <= 0) {
    await addFreeEntry(contest, userId)
    return contestView(postId, userId)
  }

  const row: GameEntryDoc = {
    id: randomUUID(),
    contestId: contest.id,
    postId,
    userId,
    attempts: 0,
    joinedAt: new Date().toISOString(),
    paid: false,
  }
  try {
    await entries.insertOne(row)
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return contestView(postId, userId)
    throw e
  }
  try {
    await applyWalletDelta(userId, -contest.entryFee)
    await applyWalletDelta(GAME_ESCROW_WALLET_ID, contest.entryFee)
    await entries.updateOne({ id: row.id }, { $set: { paid: true } })
    await db.collection<GameContestDoc>('game_contests').updateOne({ id: contest.id }, { $inc: { pot: contest.entryFee } })
    await appendPurchaseLedger([
      { purchaseId: contest.id, userId, amount: -contest.entryFee, role: 'game_player', kind: 'game_entry' },
    ])
  } catch (e) {
    await entries.deleteOne({ id: row.id }).catch(() => {})
    fail(400, e instanceof Error ? e.message : '购买门票失败')
  }
  return contestView(postId, userId)
}

/** 每次提问/猜词计一次；付费赛必须先买票，免费赛自动建参赛记录 */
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
    if (contest.entryFee > 0) fail(402, '请先购买门票')
    const fresh = await addFreeEntry(contest, viewerId)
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

export async function setEntryFee(post: { game?: { entryFee?: number } }, raw: unknown): Promise<number> {
  const fee = entryFeeOf(raw)
  if (post.game) post.game.entryFee = fee
  return fee
}
