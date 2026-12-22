import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { validTrack, type Receipt } from '@/lib/jetRun'

export type RunResult = Pick<
  Receipt,
  'meters' | 'coins' | 'rides' | 'gross' | 'sparks' | 'share' | 'cargo'
> & {
  state: 'checkpoint' | 'crash' | 'exit'
  ticks: number
  savedAt: Date
  draw: 'locked' | 'used' | 'available'
}

export type GameRunLog = {
  _id: string
  userId: string
  startedAt: Date
  track: number
  result?: RunResult
  award?: number
  drawnAt?: Date
}

type TicketOwner = {
  _id: string
  run?: { id: string; started: number; launch?: { at: number; track: number } }
}

// The ticket is created in the lobby. Log only the first press, never opening the lobby.
export async function logLaunch(userId: string, id: string, track: number, now = new Date()) {
  if (typeof id !== 'string' || id.length !== 36 || !validTrack(track)) fail(400, '无效的飞行记录')
  const db = await getDb()
  const owner = await db.collection<TicketOwner>('star_progress').findOneAndUpdate(
    {
      _id: userId,
      'run.id': id,
      'run.receipt': { $exists: false },
      'run.started': { $gte: +now - 600000 },
    },
    [{ $set: { 'run.launch': { $ifNull: ['$run.launch', { at: +now, track }] } } }],
    { returnDocument: 'after', projection: { 'run.launch': 1 } },
  )
  const launch = owner?.run?.launch
  if (!launch) return false
  await db
    .collection<GameRunLog>('game_run_logs')
    .updateOne(
      { _id: id },
      { $setOnInsert: { userId, startedAt: new Date(launch.at), track: launch.track } },
      { upsert: true },
    )
    .catch(() => console.warn('[run-log] launch unavailable', id))
  return launch.track === track
}

// Runs stay independent of the wallet. A logging failure must never invalidate an accepted settlement.
export async function logProgress(
  userId: string,
  run: { id: string; started: number },
  receipt: Receipt,
  ticks: number,
  state: RunResult['state'],
  now: Date,
) {
  const { track, meters, coins, rides, gross, sparks, share } = receipt
  const result: RunResult = {
    ticks,
    state,
    meters,
    coins,
    rides,
    gross,
    sparks,
    share,
    savedAt: now,
    ...(receipt.cargo ? { cargo: receipt.cargo } : {}),
    draw: !receipt.odds.length ? 'locked' : receipt.claimed ? 'used' : 'available',
  }
  // A late checkpoint must not undo a finish, including an exit at the same tick.
  const useNew =
    state !== 'checkpoint'
      ? true
      : {
          $and: [
            { $eq: [{ $ifNull: ['$result.state', 'checkpoint'] }, 'checkpoint'] },
            { $lt: [{ $ifNull: ['$result.ticks', -1] }, ticks] },
          ],
        }
  await (await getDb()).collection<GameRunLog>('game_run_logs').updateOne(
    { _id: run.id },
    [
      {
        $set: {
          userId: { $literal: userId },
          track: { $cond: [useNew, track, '$track'] },
          startedAt: { $ifNull: ['$startedAt', new Date(run.started)] },
          result: { $cond: [useNew, { $literal: result }, '$result'] },
        },
      },
    ],
    { upsert: true },
  )
}

// A concurrent claim can commit before the finish log. Preserve it even if launch was missed.
export async function logDraw(
  userId: string,
  run: { id: string; started: number },
  track: number,
  award: number,
  now: Date,
) {
  await (await getDb()).collection<GameRunLog>('game_run_logs').updateOne(
    { _id: run.id },
    [
      {
        $set: {
          userId: { $literal: userId },
          track,
          startedAt: { $ifNull: ['$startedAt', new Date(run.started)] },
          award: { $ifNull: ['$award', award] },
          drawnAt: { $ifNull: ['$drawnAt', now] },
        },
      },
    ],
    { upsert: true },
  )
}
