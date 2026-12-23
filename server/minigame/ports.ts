import { baseline, rule } from '@/lib/miniBalance'
import type { PilotIdentity } from '@/lib/miniGame'
import type { Db } from 'mongodb'
import {
  byDistance,
  localLots,
  plotId,
  positions,
  visitorReward,
  type Estate,
  type Landmark,
  type PortView,
  type Traffic,
} from '@/lib/miniPort'

export type Passes = Record<string, Omit<Traffic, 'week'> & { days: number[]; lease?: string }>
const beijingDay = (now: number) => Math.floor((now + 8 * 3600000) / 86400000)
const collection = 'minigame_players'
// A unique multikey index arbitrates simultaneous purchases on standalone MongoDB.
// Only owners have an index entry, empty inventories do not collide.
export const ensureLandIndex = (db: Db) =>
  db.collection(collection).createIndex(
    { 'profile.lots.id': 1 },
    {
      unique: true,
      name: 'exclusive_land',
      partialFilterExpression: { 'profile.lots.id': { $exists: true } },
    },
  )
export async function buildings(db: Db, track: number): Promise<Landmark[]> {
  const ids = positions.map((_, i) => plotId(track, i))
  const pilots = await db
    .collection<{ pilot: string; identity?: PilotIdentity; profile: { lots: Estate[]; callsign?: number } }>(
      collection,
    )
    .find(
      { 'profile.lots.id': { $in: ids } },
      {
        projection: {
          _id: 0,
          pilot: 1,
          'identity.name': 1,
          'identity.avatarUrl': 1,
          'profile.lots': 1,
          'profile.callsign': 1,
        },
      },
    )
    .toArray()
  return pilots
    .flatMap((p) =>
      localLots(p.profile.lots, track, p.pilot, p.profile.callsign).map((lot) =>
        p.identity ? { ...lot, name: p.identity.name, avatarUrl: p.identity.avatarUrl } : lot,
      ),
    )
    .sort(byDistance)
}

// Visitors update only their own document, atomically with the accepted replay.
// No visitor balance is debited. Store totals at the level actually encountered.
export function recordPasses(
  passes: Passes,
  pilot: string,
  track: number,
  route: Landmark[],
  meters: number,
  now: number,
) {
  if (meters <= 0) return
  const day = beijingDay(now)
  const occupied = new Map(route.map((b) => [b.id, b]))
  for (const [index, [distance]] of positions.entries()) {
    if (meters < distance) break
    const id = plotId(track, index)
    const b = occupied.get(id)
    if (b?.owner === pilot) continue
    const k = 'p' + id,
      previous = passes[k]
    if (previous?.days.some((d) => d >= day)) continue
    const days = [...(previous?.days ?? []).filter((d) => d >= day - rule('days')), day]
    // Footfall belongs to the plot even while vacant. Earnings belong only to
    // the ownership period the runner actually saw, including after a repurchase.
    const same = previous && previous.lease === b?.lease
    passes[k] = {
      days,
      ...(b?.lease ? { lease: b.lease } : {}),
      visits: (same ? previous.visits : 0) + (b ? 1 : 0),
      units: (same ? previous.units : 0) + (b ? visitorReward(b.level) : 0),
    }
  }
}

// Aggregate the configured window for this route. Lifetime rewards are
// separate and do not expire when visitor days leave the pricing window.
export async function portView(
  db: Db,
  track: number,
  now = Date.now(),
  days = baseline.days,
): Promise<PortView> {
  const route = await buildings(db, track)
  const stats: PortView['stats'] = {}
  const today = beijingDay(now)
  const ids = positions.map((_, i) => plotId(track, i))
  const owners = new Map(route.map((b) => [b.id, b]))
  for (const id of ids) stats[id] = { visits: 0, units: 0, week: 0 }
  // A single sparse aggregation per route. Avoid 501 separate predicates and
  // 1,503 generated accumulators. Past leases still count towards footfall.
  const totals = db.collection(collection).aggregate<{
    _id: { key: string; lease: string | null }
    visits: number
    units: number
    week: number
  }>([
    { $match: { passes: { $exists: true } } },
    { $project: { _id: 0, pass: { $objectToArray: '$passes' } } },
    { $unwind: '$pass' },
    { $match: { 'pass.k': { $in: ids.map((id) => 'p' + id) } } },
    {
      $group: {
        _id: { key: '$pass.k', lease: { $ifNull: ['$pass.v.lease', null] } },
        visits: { $sum: '$pass.v.visits' },
        units: { $sum: '$pass.v.units' },
        week: {
          $sum: {
            $size: {
              $filter: {
                input: { $ifNull: ['$pass.v.days', []] },
                as: 'd',
                cond: { $and: [{ $gte: ['$$d', today - days] }, { $lt: ['$$d', today] }] },
              },
            },
          },
        },
      },
    },
  ])
  for await (const row of totals) {
    const id = Number(row._id.key.slice(1))
    stats[id].week += row.week
    const owner = owners.get(id)
    if (!owner || (owner.lease ?? null) !== row._id.lease) continue
    stats[id].visits += row.visits
    stats[id].units += row.units
  }
  return { buildings: route, stats }
}
