import type { Db } from 'mongodb'
import type { Cargo } from '@/lib/jetLoot'
import type { Run } from '@/lib/jetRun'
import { UNIT, type MiniPlatform, type Result } from '@/lib/miniGame'

// Only public pilot IDs and server-verified values belong in the operator log.
export type FlightStats = Pick<Run, 'tick' | 'meters' | 'coins' | 'rides'> & {
  chest: boolean
  cargo?: Cargo
}
type SavedFlight = {
  id: string
  began: number
  touched: number
  track: number
  snapshot?: Pick<Run, 'tick' | 'meters' | 'coins' | 'rides'>
  receipt?: Result
  stats?: FlightStats
}
type SavedPlayer = {
  platform?: MiniPlatform
  pilot: string
  version: number
  profile: { best: number[] }
  flight?: SavedFlight
}

export async function writeMiniLog(db: Db, player: SavedPlayer) {
  const { pilot, version, flight } = player
  if (!flight) return
  const { receipt, track, stats, snapshot } = flight
  const latest = stats ?? snapshot
  const at = new Date(flight.touched)
  const drew = receipt && (stats?.chest || receipt.bonus > 0)
  const source = player.platform ?? 'wechat'
  const log = {
    _id: flight.id,
    source,
    pilot,
    userId: (source === 'wechat' ? 'wx:' : 'tt:') + pilot,
    revision: version,
    startedAt: new Date(flight.began),
    track,
    ...(receipt || latest
      ? {
          result: {
            state: receipt ? (receipt.extracted ? 'exit' : 'crash') : 'checkpoint',
            savedAt: at,
            ...(latest
              ? { ticks: latest.tick, meters: latest.meters, coins: latest.coins, rides: latest.rides }
              : {}),
            // Old receipts have no run stats. The personal best is exact only for a record-setting run.
            ...(receipt?.record && !latest ? { meters: player.profile.best[track] } : {}),
            ...(receipt ? { sparks: receipt.units / UNIT } : {}),
            ...(stats?.cargo ? { cargo: stats.cargo } : {}),
            ...(stats ? { draw: stats.chest ? 'used' : 'locked' } : {}),
          },
        }
      : {}),
    ...(receipt && !stats ? { partial: true } : {}),
    ...(drew ? { award: receipt.bonus, drawnAt: at } : {}),
  }
  // A late launch, checkpoint or retry cannot replace a newer settlement.
  await db.collection<{ _id: string }>('game_run_logs').updateOne(
    { _id: flight.id, source },
    [
      {
        $replaceWith: {
          $cond: [{ $lt: [{ $ifNull: ['$revision', -1] }, version] }, { $literal: log }, '$$ROOT'],
        },
      },
    ],
    { upsert: true },
  )
}

// Pre-logging clients retained one flight per pilot. Never create synthetic earlier runs.
export async function backfillWechatLogs(db: Db, now = new Date()) {
  const key = 'wechat-game-logs-v1'
  const migrations = db.collection<{ _id: string; completedAt: Date }>('schema_migrations')
  if (await migrations.findOne({ _id: key })) return
  await db
    .collection('minigame_players')
    .updateMany({ activeAt: { $exists: false }, 'flight.touched': { $type: 'number' } }, [
      { $set: { activeAt: '$flight.touched' } },
    ])
  const cursor = db
    .collection<SavedPlayer>('minigame_players')
    .find(
      { 'flight.began': { $gte: +now - 90 * 86400000 } },
      { projection: { _id: 0, platform: 1, pilot: 1, version: 1, 'profile.best': 1, flight: 1 } },
    )
  for await (const player of cursor) await writeMiniLog(db, player)
  await migrations.updateOne({ _id: key }, { $setOnInsert: { completedAt: now } }, { upsert: true })
}
