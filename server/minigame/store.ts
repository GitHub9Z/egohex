import {
  contribute,
  earned,
  hasInvitation,
  manageMentors,
  mentorBoard,
  onInvitation,
  type Mentorship,
} from './mentors'
import { scaledIncome, rule, withBalance, type Balance } from '@/lib/miniBalance'
import { createHash, randomInt, randomUUID } from 'node:crypto'
import type { Db } from 'mongodb'
import { fail } from '@server/errors'
import { writeMiniLog, type FlightStats } from './runLog'
import {
  HZ,
  LOT_SIZE,
  START_POWER,
  START_HOVER,
  newRun,
  replaySegment,
  runOdds,
  runPrize,
  validTrack,
  type Run,
  type Starter,
} from '@/lib/jetRun'
import { buildings, portView, recordPasses, ensureLandIndex, type Passes } from './ports'
import { flightBalance, latest, snapshot, syncProfile } from './balance'
import { pending, pilotName, stationStyles, trackOf, transactLand, validPlot } from '@/lib/miniPort'
import { signatureStyle } from '@/lib/miniShowcase'
import { canLaunch, returnGear, spendKit } from '@/lib/miniKit'
import { shopPage } from '@/lib/miniAlbum'
import { canExtract, cargoFor } from '@/lib/jetLoot'
import { deposit } from '@/lib/treasures'
import {
  changeInventory,
  chestBonus,
  fresh,
  SEGMENT_TICKS,
  UNIT,
  creditProgress,
  flightLoadout,
  preparedRun,
  payout,
  normalizeProfile,
  type Loadout,
  type GameReply,
  type Profile,
  type MiniPlatform,
  type PilotIdentity,
  type RequestBody,
  type Result,
  type Segment,
} from '@/lib/miniGame'

type Flight = {
  mentorLink?: string
  balance?: Balance
  launch?: string
  id: string
  loadout?: Loadout
  precision?: boolean
  seed: number
  track: number
  starter?: Starter
  began: number
  touched: number
  snapshot?: Run
  digest?: string
  receipt?: Result
  stats?: FlightStats
}
type Player = Mentorship & {
  _id: string
  pilot: string
  platform?: MiniPlatform
  identity?: PilotIdentity
  identityRemoved?: boolean
  createdAt?: number
  activeAt?: number
  version: number
  profile: Profile
  // Append-only catalog contributions, separate from the user's current inventory.
  passes?: Passes
  retired?: string[]
  scores: Record<string, number>
  flight?: Flight
}
const players = (db: Db) => db.collection<Player>('minigame_players')
const conflict = () => fail(409, '存档已更新，请同步')
const invalid = () => fail(400, '飞行记录校验失败')
const reply = (p: Player, now: number): GameReply => ({
  pilot: p.pilot,
  ...(hasInvitation(p, now) && { invited: true }),
  ...(p.identity && { identity: { name: p.identity.name, avatarUrl: p.identity.avatarUrl } }),
  ...(p.identityRemoved && { identityRemoved: true }),
  version: p.version,
  profile: normalizeProfile(p.profile),
  now,
})

// Flight verification needs ownership and leases, never owners' personal data.
function savedFlight(flight: Flight) {
  if (!flight.loadout?.buildings.length) return flight
  const buildings = flight.loadout.buildings.map(({ id, level, owner, lease }) => ({
    id,
    level,
    owner,
    ...(lease && { lease }),
  }))
  return { ...flight, loadout: { ...flight.loadout, buildings } }
}

const ticketFor = ({ id, seed, precision, loadout }: Flight) => ({ id, seed, precision, loadout })

export async function setIdentity(db: Db, account: string, identity: PilotIdentity | null, atLogin = false) {
  // A delayed login in another window must not republish a profile the user deleted.
  const updated = await players(db).updateOne(
    { _id: account, ...(atLogin && { identityRemoved: { $ne: true } }) },
    identity
      ? { $set: { identity }, $unset: { identityRemoved: '' } }
      : { $unset: { identity: '' }, $set: { identityRemoved: true } },
  )
  if (!updated.matchedCount && !atLogin) fail(401, '请重新登录')
  return play(db, account, { op: 'profile' })
}

export async function openGame(
  db: Db,
  account: string,
  now = Date.now(),
  platform: MiniPlatform = 'wechat',
  apprenticeCode?: string,
) {
  const config = await latest(db)
  const profile: Profile = withBalance(config, () => fresh())
  profile.balanceRevision = config.revision
  const result = await players(db).findOneAndUpdate(
    { _id: account },
    {
      $setOnInsert: {
        profile,
        scores: {},
        version: 0,
        createdAt: now,
        platform,
        pilot: createHash('sha256')
          .update('pilot:' + account)
          .digest('hex')
          .slice(0, 10)
          .toUpperCase(),
      },
      $max: { activeAt: now },
    },
    {
      upsert: true,
      includeResultMetadata: true,
      returnDocument: 'after',
      projection: { flight: 0, passes: 0, retired: 0, mentorCredits: 0 },
    },
  )
  const row = result.value!
  await syncProfile(db, normalizeProfile(row.profile), config, now)
  const social = apprenticeCode
    ? await onInvitation(db, row, apprenticeCode, !!result.lastErrorObject?.upserted, now)
    : {}
  return { ...reply(row, now), balance: snapshot(config), ...social }
}

function validateSegment(row: Player, s: Segment, now: number) {
  const flight = row.flight
  if (!flight || flight.id !== s?.id) return fail(409, '本局已被新一局替换')
  if (
    !['save', 'extract', 'crash'].includes(s.mode) ||
    !Number.isSafeInteger(s.from) ||
    !Number.isSafeInteger(s.ticks) ||
    !Array.isArray(s.edges) ||
    !Array.isArray(s.actions) ||
    s.ticks <= s.from ||
    s.ticks - s.from > SEGMENT_TICKS
  )
    return invalid()
  const digest = createHash('sha256')
    .update(JSON.stringify([s.from, s.ticks, s.mode, s.edges, s.actions]))
    .digest('hex')
  // A lost response may be retried, never a different ending for the same ticket.
  if (flight.digest === digest) return false
  if (flight.receipt || (flight.snapshot?.tick ?? 0) !== s.from) return conflict()
  if (now - flight.touched > 30 * 60 * 1000) fail(410, '本局已过期')
  if ((now - flight.began + 250) * HZ < s.ticks * 1000) return invalid()
  const run = replaySegment(
    flight.snapshot ??
      (flight.loadout?.kit
        ? preparedRun(flight.seed, flight.track, flight.loadout)
        : newRun(flight.seed, undefined, flight.track, true, flight.precision, flight.loadout?.perks)),
    {
      id: flight.id,
      starter: flight.starter,
      track: flight.track,
      from: s.from,
      ticks: s.ticks,
      edges: s.edges,
      actions: s.actions,
    },
  )
  if (!run) return invalid()
  flight.touched = now
  flight.digest = digest
  if (s.mode === 'save') {
    if (run.ended || s.ticks - s.from !== SEGMENT_TICKS) return invalid()
    flight.snapshot = run
    return true
  }
  const extracted = s.mode === 'extract'
  if (extracted ? run.ended || run.hunt?.entered !== run.tick || !canExtract(run) : !run.ended)
    return invalid()
  const p = row.profile
  const { track, meters, coins } = run
  creditProgress(p, meters, flight.loadout)
  if (flight.loadout?.buildings)
    recordPasses((row.passes ??= {}), row.pilot, track, flight.loadout.buildings, meters, now)
  const units = payout(meters, coins, track, flight.loadout)
  const bonus =
    run.slotAt <= 0
      ? 0
      : flight.precision
        ? chestBonus(meters)
        : scaledIncome(runPrize(runOdds(meters), randomInt(LOT_SIZE)) * UNIT) / UNIT
  const record = meters > p.best[track]
  const cargo = cargoFor(run, extracted)
  if (cargo?.extracted) p.vault = deposit(p.vault, cargo.items)
  // Worn gear comes back only with a pilot who extracted.
  if (extracted && flight.loadout?.rogue) returnGear(p, flight.loadout.kit)
  p.units += units + Math.round(bonus * UNIT)
  p.flights++
  if (record) row.scores['t' + track] = p.best[track] = meters
  flight.receipt = { units, bonus, record, extracted }
  flight.stats = {
    tick: run.tick,
    meters,
    coins,
    rides: run.rides,
    chest: run.slotAt > 0,
    ...(cargo ? { cargo } : {}),
  }
  delete flight.snapshot
  return true
}

async function logAccepted(db: Db, row: Player) {
  // Logging is independent of the wallet. A network retry can repair a missed write.
  await writeMiniLog(db, row).catch(() => console.warn('[run-log] minigame log unavailable', row.flight?.id))
}

export async function play(
  db: Db,
  account: string,
  body: Exclude<RequestBody, { op: 'login' | 'identity' }>,
  now = Date.now(),
): Promise<GameReply> {
  const config = await latest(db)
  const balance = snapshot(config)
  const run = <T>(fn: () => T) => withBalance(balance, fn)
  const windowDays = run(() => rule('days'))
  const col = players(db)
  const settling = body.op === 'segment' && body.segment?.mode !== 'save'
  const row = await col.findOne(
    { _id: account },
    {
      projection: {
        ...(!settling && { passes: 0, mentorCredits: 0 }),
        ...(body.op !== 'start' &&
          body.op !== 'segment' &&
          !(body.op === 'profile' && body.launch) && { flight: 0 }),
        ...((body.op !== 'change' || body.change?.kind !== 'sell') && { retired: 0 }),
      },
    },
  )
  if (!row) fail(401, '请重新登录')
  normalizeProfile(row.profile)
  if ((body.op === 'start' || body.op === 'change') && (body.balanceRevision ?? 0) !== balance.revision)
    fail(412, body.balanceRevision === undefined ? '请更新小游戏后重试' : '数值已更新，请确认后再操作')
  if ((row.profile.balanceRevision ?? 0) > balance.revision) return conflict()
  await syncProfile(db, row.profile, config, now)
  const respond = (record: Player = row) => ({ ...reply(record, now), balance })
  const catalog = async () =>
    (await col.distinct('retired', { retired: { $exists: true } })).filter(
      (key): key is string => typeof key === 'string',
    )
  let credit = false
  switch (body.op) {
    case 'mentors': {
      const c = body.command
      if (c?.action !== 'claim') return { ...respond(), mentors: await manageMentors(db, row, c, now) }
      if (c.version !== row.version) fail(422, '存档已更新，请刷新')
      const total = await earned(db, row.pilot)
      const amount = total - (row.mentorClaimed ?? 0)
      if (amount <= 0) fail(422, '暂无可领火花')
      if (!Number.isSafeInteger(row.profile.units + amount)) fail(422, '余额异常')
      row.profile.units += amount
      row.mentorClaimed = total
      break
    }
    case 'port': {
      if (!validTrack(body.track)) fail(400, '无效航线')
      return { ...respond(), port: await portView(db, body.track, now, windowDays) }
    }
    case 'shop': {
      if (!Number.isSafeInteger(body.page) || body.page < 0 || body.page > 25000) fail(400, '无效页码')
      return { ...respond(), shop: shopPage(await catalog(), body.page, body.part) }
    }
    case 'profile': {
      // A lost response after spending supplies can be recovered without another debit.
      const f = row.flight
      if (body.launch && f?.launch === body.launch && !f.digest && now - f.began <= 60000) {
        if (f.loadout?.buildings.length) {
          const current = new Map((await buildings(db, f.track)).map((b) => [b.id, b]))
          f.loadout.buildings = f.loadout.buildings.map((lot) => {
            const b = current.get(lot.id)
            return b?.owner === lot.owner ? { ...lot, name: b.name, avatarUrl: b.avatarUrl } : lot
          })
        }
        return { ...respond(), balance: flightBalance(f.balance), ticket: ticketFor(f) }
      }
      return respond()
    }
    case 'leaderboard': {
      if (!validTrack(body.track)) fail(400, '无效航线')
      const key = 't' + body.track
      const field = 'scores.' + key
      const leaders = await col
        .find(
          { [field]: { $gt: 0 } },
          {
            projection: {
              pilot: 1,
              'identity.name': 1,
              'identity.avatarUrl': 1,
              scores: 1,
              _id: 0,
              'profile.callsign': 1,
              'profile.album.scene': 1,
              'profile.album.meters': 1,
              'profile.album.unlocked': 1,
              'profile.album.keys': 1,
              'profile.album.sold': 1,
              'profile.rides': 1,
              'profile.lots.id': 1,
              'profile.lots.level': 1,
            },
          },
        )
        .sort({ [field]: -1, pilot: 1 })
        .limit(5)
        .toArray()
      return {
        ...respond(),
        leaders: leaders.map((r) => ({
          pilot: r.pilot,
          name: r.identity?.name || pilotName(r.pilot, r.profile?.callsign),
          ...(r.identity?.avatarUrl && { avatarUrl: r.identity.avatarUrl }),
          meters: r.scores[key],
          ...run(() => signatureStyle(r.profile)),
          stations: stationStyles(r.profile?.lots),
          ...(r.profile?.album?.scene && { scene: r.profile.album.scene }),
        })),
      }
    }
    case 'start': {
      if (body.version !== row.version) return conflict()
      const problem = run(() => canLaunch(row.profile, body.track))
      if (problem) fail(400, problem)
      // 1.9 clients play the new rules. Older ones keep their own.
      const rogue = body.rules === 'rogue'
      const modern = body.rules === 'kit' || rogue
      if (modern) {
        if (body.starter !== undefined) fail(400, '无效开局道具')
      } else {
        // A previous client can only activate a matching prepaid single-use item.
        if (!body.starter || !Object.hasOwn(START_POWER, body.starter)) fail(400, '无效开局道具')
        const required = body.starter === 'rush' ? 'boost' : body.starter
        if (row.profile.kit.packed.length !== 1 || row.profile.kit.packed[0] !== required)
          fail(400, '请更新小游戏并从商店购买道具')
      }
      const kit = spendKit(row.profile)
      const route = modern || body.rules === 'gear' ? await buildings(db, body.track) : []
      row.flight = {
        ...(row.mentor && { mentorLink: row.mentor.link }),
        balance,
        ...(modern && typeof body.launch === 'string' && body.launch.length <= 64 && { launch: body.launch }),
        precision: modern || body.rules === 'precision' || body.rules === 'gear',
        ...(modern || body.rules === 'gear'
          ? {
              loadout: run(() =>
                flightLoadout(
                  row.profile,
                  route,
                  modern ? kit : undefined,
                  modern && body.assist === 'hover' ? START_HOVER : undefined,
                  rogue,
                ),
              ),
            }
          : {}),
        id: randomUUID(),
        seed: randomInt(1, 0x7fffffff),
        ...(body.starter ? { starter: body.starter } : {}),
        track: body.track,
        began: now,
        touched: now,
      }
      break
    }
    case 'change': {
      if (body.version !== row.version) return conflict()
      const c = body.change
      if (c?.kind === 'collect') {
        if (!validTrack(c.track)) fail(400, '无效航线')
        const { stats } = await portView(db, c.track, now, windowDays)
        const amount = pending(row.profile.lots, stats)
        if (!amount) fail(400, '暂无可领火花')
        row.profile.units += amount
        for (const lot of row.profile.lots) lot.claimed = Math.max(lot.claimed, stats[lot.id]?.units ?? 0)
        break
      }
      if (c?.kind === 'build' || c?.kind === 'sellLand') {
        if (!validPlot(c.id)) fail(400, '无效地块')
        const view = await portView(db, trackOf(c.id), now, windowDays)
        const occupied = view.buildings.find((b) => b.id === c.id)
        if (occupied && occupied.owner !== row.pilot) fail(400, '地块已有业主，请刷新')
        const error = run(() => transactLand(row.profile, c, view.stats[c.id], randomUUID()))
        if (error) fail(400, error)
        if (c.kind === 'build' && c.level === 0) await ensureLandIndex(db)
        break
      }
      let stock: string[] = []
      if (c?.kind === 'open') stock = await catalog()
      if (
        c?.kind === 'buy' &&
        typeof c.key === 'string' &&
        (await col.findOne({ retired: c.key }, { projection: { _id: 1 } }))
      )
        stock = [c.key]
      const error = run(() => changeInventory(row.profile, c, now, (limit) => randomInt(limit), stock))
      if (error) fail(400, error)
      // One CAS makes both the new design and seller's reward visible together.
      if (c.kind === 'sell' && !row.retired?.includes(c.key)) (row.retired ??= []).push(c.key)
      break
    }
    case 'segment':
      if (!withBalance(flightBalance(row.flight?.balance), () => validateSegment(row, body.segment, now))) {
        await logAccepted(db, row)
        return { ...respond(), receipt: row.flight?.receipt }
      }
      if (row.flight?.receipt) {
        const flight = row.flight
        credit = contribute(
          row,
          flight.mentorLink,
          flight.receipt!.units,
          withBalance(flightBalance(flight.balance), () => rule('mentorPct')),
        )
      }
      break
    default:
      fail(400, '无效操作')
  }
  // One document update covers the flight, loot, record, store and balance.
  const save = (includeCredit: boolean) =>
    col
      .updateOne(
        { _id: account, version: row.version, ...(includeCredit && { 'mentor.link': row.mentor!.link }) },
        {
          $set: {
            profile: row.profile,
            ...(includeCredit && { mentorCredits: row.mentorCredits }),
            ...(body.op === 'mentors' && { mentorClaimed: row.mentorClaimed }),
            scores: row.scores,
            ...(row.passes ? { passes: row.passes } : {}),
            ...(row.retired ? { retired: row.retired } : {}),
            ...(row.flight ? { flight: savedFlight(row.flight) } : {}),
          },
          $inc: { version: 1 },
          $max: { activeAt: now },
        },
      )
      .catch((error) => {
        if (body.op === 'change' && body.change?.kind === 'build' && error?.code === 11000)
          return fail(400, '该地块已被抢先建造，请刷新')
        throw error
      })
  let updated = await save(credit)
  // If unlinked mid-settlement, keep the flight without crediting a former master.
  if (credit && !updated.matchedCount) updated = await save(false)
  if (!updated.matchedCount) {
    if (body.op === 'mentors') fail(422, '存档已更新，请刷新')
    if (body.op === 'segment') {
      const prior = await col.findOne({ _id: account })
      if (prior?.flight && prior.flight.id === row.flight?.id && prior.flight.digest === row.flight.digest)
        return { ...respond(prior), receipt: prior.flight.receipt }
    }
    return conflict()
  }
  row.version++
  if (body.op === 'start' || body.op === 'segment') await logAccepted(db, row)
  const data: GameReply = respond()
  if (body.op === 'start' && row.flight) data.ticket = ticketFor(row.flight)
  if (
    body.op === 'change' &&
    (body.change.kind === 'build' || body.change.kind === 'sellLand' || body.change.kind === 'collect')
  ) {
    const track = body.change.kind === 'collect' ? body.change.track : trackOf(body.change.id)
    data.port = await portView(db, track, now, windowDays)
  }
  if (body.op === 'mentors') data.mentors = await mentorBoard(db, row.pilot, now)
  if (body.op === 'segment') data.receipt = row.flight?.receipt
  return data
}
