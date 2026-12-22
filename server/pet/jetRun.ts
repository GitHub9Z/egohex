import { canExtract, cargoFor } from '@/lib/jetLoot'
import { chestStage, complete } from './tasks'
import { DAILY, reward } from '@/lib/starRewards'
import { randomInt, randomUUID } from 'node:crypto'
import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import {
  LOT_SIZE,
  runOdds,
  validTrack,
  TRACKS,
  runPrize,
  HZ,
  replaySegment,
  newRun,
  flightCredit,
  settleFlight,
  GOAL,
  isRunCheckpoint,
  type Run,
  type Ticket,
  type Trace,
  type Receipt,
} from '@/lib/jetRun'
import { trackRecords, type MapBest, type RecordShare } from './mapRecords'
import { today } from './rewards'
import { logDraw, logProgress } from './runLog'

type Ledger = {
  _id: string
  run?: {
    id: string
    seed: number
    holders: (string | null)[]
    started: number
    launch?: { at: number; track: number }
    touched?: number
    snapshot?: Run
    checkpoint?: Receipt
    receipt?: Receipt
  }
  missions?: Record<string, { flight?: number }>
  runDays?: Record<string, number>
  slotEntries?: { title: string; amount: number; at: string }[]
  mapBests?: Record<string, MapBest>
  recordShares?: RecordShare[]
  runBest?: number
  flightDays?: Record<string, number>
  recordDays?: Record<string, number>
  runUnits?: number
}

function runDay(row: Ledger | null, date: string) {
  return {
    runDate: date,
    dailyUnits: row?.flightDays?.[date] ?? 0,
    dailyBonus: row?.recordDays?.[date] ?? 0,
  }
}

async function ledger() {
  return (await getDb()).collection<Ledger>('star_progress')
}

// Starting a new run supersedes any unfinished run on another tab/device.
export async function startRun(userId: string, now = new Date()): Promise<Ticket> {
  const col = await ledger()
  const id = randomUUID()
  const seed = randomInt(2 ** 32)
  const { holders, records } = await trackRecords(userId)
  const row = await col.findOneAndUpdate(
    { _id: userId },
    { $set: { run: { id, seed, holders, started: +now } } },
    {
      upsert: true,
      returnDocument: 'after',
      projection: { runBest: 1, flightDays: 1, recordDays: 1 },
    },
  )
  const date = today(now).date
  return {
    id,
    seed,
    records,
    ...runDay(row, date),
    best: row?.runBest ?? 0,
    claimed: false,
  }
}

// Validate bounded segments. Only server-generated simulation state can be resumed.
// CAS on both the ticket and the prior tick prevents double settlement or a
// client splicing two alternate continuations of the same prefix.
export async function finishRun(
  userId: string,
  trace: Trace,
  now = new Date(),
  checkpoint = false,
): Promise<Receipt> {
  if (typeof trace?.id !== 'string' || trace.id.length !== 36) fail(400, '无效的飞行记录')
  const col = await ledger()
  const filter = { _id: userId, 'run.id': trace.id }
  const row = await col.findOne(filter, {
    projection: {
      mapBests: 1,
      recordShares: 1,
      run: 1,
      runBest: 1,
      flightDays: 1,
      recordDays: 1,
      missions: 1,
    },
  })
  if (!row?.run) fail(409, '本局已被新一局替换')
  const run = row.run
  if (run.receipt) return run.receipt
  if (+now - (run.touched ?? run.started) > 600000) fail(410, '本局已过期，请重新开始')
  const from = run.snapshot?.tick ?? 0
  const track = run.snapshot?.track ?? (trace.track === undefined ? 0 : trace.track)
  if (!run.launch) fail(409, '起飞尚未确认，请稍后重试')
  if (track !== run.launch.track) fail(400, '起飞后不能更换赛道')
  if (
    (trace.exit !== undefined && typeof trace.exit !== 'boolean') ||
    (trace.extract !== undefined && typeof trace.extract !== 'boolean') ||
    (checkpoint && trace.exit && !trace.extract)
  )
    fail(400, '无效的飞行记录')
  if (checkpoint && run.snapshot?.tick === trace.ticks && run.checkpoint) return run.checkpoint
  if (!validTrack(track) || (trace.track !== undefined && trace.track !== track)) fail(400, '无效赛道')
  if (
    !run.holders ||
    (run.snapshot &&
      (run.snapshot.track === undefined || !run.snapshot.hand || run.snapshot.energy === undefined))
  )
    fail(409, '赛道已更新，请重新开始')
  // Lobby time cannot be turned into flight time. Allow network jitter on the first press.
  const elapsed = +now - run.started
  const budget = Math.min(elapsed + 100, +now - run.launch.at + 1200)
  if (!Number.isSafeInteger(trace.ticks) || budget < (trace.ticks * 1000) / HZ) fail(400, '飞行记录校验失败')
  const checked =
    trace.exit === true &&
    !checkpoint &&
    run.snapshot &&
    trace.from === from &&
    trace.ticks === from &&
    Array.isArray(trace.edges) &&
    !trace.edges.length &&
    (trace.actions === undefined || (Array.isArray(trace.actions) && !trace.actions.length)) &&
    (trace.starter === undefined || trace.starter === run.snapshot.starter)
      ? run.snapshot
      : replaySegment(run.snapshot ?? newRun(run.seed, undefined, track), trace)
  if (!checked || (checkpoint ? checked.ended : !checked.ended && trace.exit !== true))
    fail(400, '飞行记录校验失败')
  if (checkpoint && checked.goalTick !== trace.ticks && !isRunCheckpoint(trace.ticks, track))
    fail(400, '无效存档点')
  if (trace.extract && (trace.extract !== true || checkpoint || trace.exit !== true || !canExtract(checked)))
    fail(409, '当前无法撤离，请等待下一个撤离口')
  const cargo = checkpoint ? undefined : cargoFor(checked, trace.extract === true)
  const { meters, coins, rides } = checked
  const date = today(now).date
  const {
    paidUnits,
    shareDelta,
    receipt: credit,
  } = settleFlight(flightCredit(meters, coins, track, runDay(row, date), run.checkpoint), run.checkpoint)
  const holder = run.holders[track]
  const shares = row.recordShares ?? []
  const transfer = holder && holder !== userId && shareDelta > 0
  if (transfer) {
    const entry = shares.find((e) => e.holder === holder && e.track === track)
    if (entry) {
      entry.units += shareDelta
      entry.at = now.toISOString()
    } else shares.push({ holder, track, units: shareDelta, at: now.toISOString() })
  }
  const key = 't' + track
  const { dailyUnits, sparks, bonus } = credit
  const flight = meters >= GOAL && (run.checkpoint?.meters ?? 0) < GOAL && !row.missions?.[date]?.flight
  const receipt: Receipt = {
    meters,
    coins,
    rides,
    track,
    ...credit,
    best: Math.max(row.runBest ?? 0, meters),
    claimed: false,
    ...(cargo ? { cargo } : {}),
    slot: checked.slotAt > 0,
    odds: checked.slotAt > 0 ? runOdds(meters) : [],
    ...(flight ? { dailyFlight: DAILY.flight } : {}),
  }
  const fields: Record<string, unknown> = {
    'run.touched': +now,
    ...(checkpoint
      ? { 'run.snapshot': { $literal: checked }, 'run.checkpoint': { $literal: receipt } }
      : { 'run.receipt': receipt }),
    ...(transfer ? { recordShares: { $literal: shares } } : {}),
    ...(meters > (row.mapBests?.[key]?.meters ?? 0) ? { ['mapBests.' + key]: { meters, at: now } } : {}),
    runBest: receipt.best,
    runUnits: { $add: [{ $ifNull: ['$runUnits', 0] }, paidUnits] },
    ['flightDays.' + date]: dailyUnits,
    ...(sparks > 0
      ? {
          ['flights.' + run.id]: {
            title: TRACKS[track].name + ' · ' + meters + ' 米' + (bonus ? ' · 含里程奖 ' + bonus : ''),
            at: now.toISOString(),
            amount: sparks,
          },
        }
      : {}),
    ...(flight
      ? complete('missions.' + date + '.flight', reward('flight', DAILY.flight, date), DAILY.flight, false)
      : {}),
  }
  // Add the verified bag and finalize the run in one CAS. Never overwrite concurrent shelf changes.
  if (cargo?.extracted) {
    for (const key of new Set(cargo.items)) {
      const path = 'vault.stock.' + key
      fields[path] = { $add: [{ $ifNull: ['$' + path, 0] }, cargo.items.filter((id) => id === key).length] }
    }
    fields['vault.version'] = { $add: [{ $ifNull: ['$vault.version', 0] }, 1] }
  }
  const saved = await col.updateOne(
    { ...filter, 'run.receipt': { $exists: false }, 'run.snapshot.tick': from || { $exists: false } },
    [
      { $set: fields },
      // Retain recent itemized runs without growing the account document on every retry.
      ...(sparks > 0
        ? [{ $set: { flights: { $arrayToObject: { $slice: [{ $objectToArray: '$flights' }, -500] } } } }]
        : []),
      ...(flight ? [chestStage(date)] : []),
      ...(!checkpoint ? [{ $unset: ['run.snapshot', 'run.checkpoint'] }] : []),
    ],
  )
  if (saved.matchedCount) {
    await logProgress(
      userId,
      run,
      receipt,
      checked.tick,
      checkpoint ? 'checkpoint' : checked.crashed ? 'crash' : 'exit',
      now,
    ).catch(() => console.warn('[run-log] progress unavailable', run.id))
    return receipt
  }
  const prior = (await col.findOne(filter))?.run
  if (prior?.receipt) return prior.receipt
  if (checkpoint && prior?.snapshot?.tick === trace.ticks && prior.checkpoint) return prior.checkpoint
  fail(409, '本局存档已更新')
}

// A verified pickup grants one spin on this ticket. A miss (0) also consumes it.
export async function claimRun(
  userId: string,
  id: string,
  now = new Date(),
  roll = () => randomInt(LOT_SIZE),
): Promise<Receipt> {
  if (typeof id !== 'string' || id.length !== 36) fail(400, '无效的飞行记录')
  const col = await ledger()
  const filter = { _id: userId, 'run.id': id }
  const row = await col.findOne(filter, { projection: { run: 1 } })
  const r = row?.run?.receipt
  if (!r || !row?.run) fail(409, '本局未结算或已放弃')
  if (r.award != null) return r
  if (!r.slot || !r.odds?.length) fail(409, '本局未拾取老虎机')
  if (+now - (row.run.touched ?? row.run.started) > 600000) fail(410, '本局已过期，请重新开始')
  const date = today(now).date
  const award = runPrize(r.odds, roll())
  const receipt = { ...r, claimed: true, award }
  const result = await col.updateOne(
    { ...filter, 'run.receipt.slot': true, 'run.receipt.award': { $exists: false } },
    {
      $set: { 'run.receipt': receipt },
      $inc: { ['runDays.' + date]: award },
      ...(award
        ? {
            $push: {
              slotEntries: {
                $each: [{ title: '跑酷抽奖', amount: award, at: now.toISOString() }],
                $slice: -500,
              },
            },
          }
        : {}),
    },
  )
  if (result.matchedCount) {
    await logDraw(userId, row.run, r.track, award, now).catch(() =>
      console.warn('[run-log] draw unavailable', id),
    )
    return receipt
  }
  const prior = (await col.findOne(filter))?.run?.receipt
  if (prior?.award == null) fail(409, '本局已放弃或已被替换')
  return prior
}
