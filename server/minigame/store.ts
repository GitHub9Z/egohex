import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import type { Db } from 'mongodb'
import { fail } from '@server/errors'
import { writeWechatLog, type FlightStats } from './runLog'
import {
  HZ, LOT_SIZE, START_POWER, flightUnits, newRun, replaySegment, runOdds, runPrize, validTrack,
  type Run, type Starter,
} from '@/lib/jetRun'
import { canExtract, cargoFor } from '@/lib/jetLoot'
import { deposit } from '@/lib/treasures'
import {
  changeInventory, fresh, SEGMENT_TICKS, UNIT,
  type GameReply, type Profile, type RequestBody, type Result, type Segment,
} from '@/lib/miniGame'

type Flight = {
  id: string
  seed: number
  track: number
  starter: Starter
  began: number
  touched: number
  snapshot?: Run
  digest?: string
  receipt?: Result
  stats?: FlightStats
}
type Player = {
  _id: string
  pilot: string
  createdAt?: number
  activeAt?: number
  version: number
  profile: Profile
  scores: Record<string, number>
  flight?: Flight
}
const players = (db: Db) => db.collection<Player>('minigame_players')
const conflict = () => fail(409, '存档已更新，请同步')
const invalid = () => fail(400, '飞行记录校验失败')
const reply = (p: Player, now: number): GameReply => ({
  pilot: p.pilot, version: p.version, profile: p.profile, now,
})

export async function openGame(db: Db, account: string, now = Date.now()) {
  const row = await players(db).findOneAndUpdate(
    { _id: account },
    {
      $setOnInsert: { profile: fresh(), scores: {}, version: 0, createdAt: now, pilot: randomBytes(5).toString('hex').toUpperCase() },
      $max: { activeAt: now },
    },
    { upsert: true, returnDocument: 'after', projection: { flight: 0 } },
  )
  return reply(row!, now)
}

function validateSegment(row: Player, s: Segment, now: number) {
  const flight = row.flight
  if (!flight || flight.id !== s?.id) return fail(409, '本局已被新一局替换')
  if (!['save', 'extract', 'crash'].includes(s.mode) ||
    !Number.isSafeInteger(s.from) || !Number.isSafeInteger(s.ticks) ||
    !Array.isArray(s.edges) || !Array.isArray(s.actions) ||
    s.ticks <= s.from || s.ticks - s.from > SEGMENT_TICKS) return invalid()
  const digest = createHash('sha256').update(JSON.stringify([s.from, s.ticks, s.mode, s.edges, s.actions])).digest('hex')
  // A lost response may be retried, never a different ending for the same ticket.
  if (flight.digest === digest) return false
  if (flight.receipt || (flight.snapshot?.tick ?? 0) !== s.from) return conflict()
  if (now - flight.touched > 30 * 60 * 1000) fail(410, '本局已过期')
  if ((now - flight.began + 250) * HZ < s.ticks * 1000) return invalid()
  const run = replaySegment(flight.snapshot ?? newRun(flight.seed, undefined, flight.track), {
    id: flight.id, starter: flight.starter, track: flight.track,
    from: s.from, ticks: s.ticks, edges: s.edges, actions: s.actions,
  })
  if (!run) return invalid()
  flight.touched = now
  flight.digest = digest
  if (s.mode === 'save') {
    if (run.ended || s.ticks - s.from !== SEGMENT_TICKS) return invalid()
    flight.snapshot = run
    return true
  }
  const extracted = s.mode === 'extract'
  if (extracted ? run.ended || run.hunt?.entered !== run.tick || !canExtract(run) : !run.ended) return invalid()
  const p = row.profile
  const { track, meters, coins } = run
  const units = flightUnits(meters, coins, track)
  const bonus = run.slotAt > 0 ? runPrize(runOdds(meters), randomInt(LOT_SIZE)) : 0
  const record = meters > p.best[track]
  const cargo = cargoFor(run, extracted)
  if (cargo?.extracted) p.vault = deposit(p.vault, cargo.items)
  p.units += units + bonus * UNIT
  p.flights++
  if (record) row.scores['t' + track] = p.best[track] = meters
  flight.receipt = { units, bonus, record, extracted }
  flight.stats = { tick: run.tick, meters, coins, rides: run.rides, chest: run.slotAt > 0, ...(cargo ? { cargo } : {}) }
  delete flight.snapshot
  return true
}

async function logAccepted(db: Db, row: Player) {
  // Logging is independent of the wallet. A network retry can repair a missed write.
  await writeWechatLog(db, row).catch(() => console.warn('[run-log] WeChat log unavailable', row.flight?.id))
}

export async function play(db: Db, account: string, body: Exclude<RequestBody, { op: 'login' }>, now = Date.now()): Promise<GameReply> {
  const col = players(db)
  const row = await col.findOne({ _id: account })
  if (!row) fail(401, '请重新登录')
  switch (body.op) {
    case 'profile':
      return reply(row, now)
    case 'leaderboard': {
      if (!validTrack(body.track)) fail(400, '无效航线')
      const key = 't' + body.track
      const field = 'scores.' + key
      const leaders = await col.find({ [field]: { $gt: 0 } }, { projection: { pilot: 1, scores: 1, _id: 0 } })
        .sort({ [field]: -1, pilot: 1 }).limit(5).toArray()
      return { ...reply(row, now), leaders: leaders.map(r => ({ pilot: r.pilot, meters: r.scores[key] })) }
    }
    case 'start': {
      if (body.version !== row.version) return conflict()
      if (!validTrack(body.track) || typeof body.starter !== 'string' || !Object.hasOwn(START_POWER, body.starter))
        fail(400, '无效航线或道具')
      row.flight = {
        id: randomUUID(), seed: randomInt(1, 0x7fffffff), starter: body.starter,
        track: body.track, began: now, touched: now,
      }
      break
    }
    case 'change': {
      if (body.version !== row.version) return conflict()
      const error = changeInventory(row.profile, body.change, now)
      if (error) fail(400, error)
      break
    }
    case 'segment':
      if (!validateSegment(row, body.segment, now)) {
        await logAccepted(db, row)
        return { ...reply(row, now), receipt: row.flight?.receipt }
      }
      break
    default:
      fail(400, '无效操作')
  }
  // One document update covers the flight, loot, record, store and balance.
  const updated = await col.updateOne(
    { _id: account, version: row.version },
    { $set: { profile: row.profile, scores: row.scores, ...(row.flight ? { flight: row.flight } : {}) }, $inc: { version: 1 }, $max: { activeAt: now } },
  )
  if (!updated.matchedCount) {
    if (body.op === 'segment') {
      const prior = await col.findOne({ _id: account })
      if (prior?.flight && prior.flight.id === row.flight?.id && prior.flight.digest === row.flight.digest)
        return { ...reply(prior, now), receipt: prior.flight.receipt }
    }
    return conflict()
  }
  row.version++
  if (body.op === 'start' || body.op === 'segment') await logAccepted(db, row)
  const data = reply(row, now)
  if (body.op === 'start' && row.flight) data.ticket = { id: row.flight.id, seed: row.flight.seed }
  if (body.op === 'segment') data.receipt = row.flight?.receipt
  return data
}
