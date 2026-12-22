import type { Db } from 'mongodb'
import {
  localLots,
  plotId,
  positions,
  yieldUnits,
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
export async function buildings(db: Db, track: number) {
  const ids = positions.map((_, i) => plotId(track, i))
  const pilots = await db
    .collection<{ pilot: string; profile: { lots: Estate[] } }>(collection)
    .find({ 'profile.lots.id': { $in: ids } }, { projection: { _id: 0, pilot: 1, 'profile.lots': 1 } })
    .toArray()
  return pilots.flatMap((p) => localLots(p.profile.lots, track, p.pilot)).sort((a, b) => a.id - b.id)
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
  const day = beijingDay(now)
  for (const [index, [distance]] of positions.entries()) {
    if (meters < distance) break
    const id = plotId(track, index)
    const b = route.find((l) => l.id === id)
    if (b?.owner === pilot) continue
    const k = 'p' + id,
      previous = passes[k]
    if (previous?.days.some((d) => d >= day)) continue
    const days = [...(previous?.days ?? []).filter((d) => d >= day - 7), day]
    // Footfall belongs to the plot even while vacant. Earnings belong only to
    // the ownership period the runner actually saw, including after a repurchase.
    const same = previous && previous.lease === b?.lease
    passes[k] = {
      days,
      ...(b?.lease ? { lease: b.lease } : {}),
      visits: (same ? previous.visits : 0) + (b ? 1 : 0),
      units: (same ? previous.units : 0) + (b ? yieldUnits[b.level - 1] : 0),
    }
  }
}

// Aggregate the bounded eight-day window for this route. Lifetime rewards are
// separate and do not expire when visitor days leave the pricing window.
export async function portView(db: Db, track: number, now = Date.now()): Promise<PortView> {
  const route = await buildings(db, track)
  const stats: PortView['stats'] = {}
  const group: Record<string, unknown> = { _id: null }
  const today = beijingDay(now)
  const ids = positions.map((_, i) => plotId(track, i))
  for (const id of ids) {
    const field = '$passes.p' + id + '.'
    const building = route.find((b) => b.id === id)
    group['week' + id] = {
      $sum: {
        $size: {
          $filter: {
            input: { $ifNull: [field + 'days', []] },
            as: 'd',
            cond: { $and: [{ $gte: ['$$d', today - 7] }, { $lt: ['$$d', today] }] },
          },
        },
      },
    }
    if (!building) continue
    for (const name of ['visits', 'units']) {
      group[name + id] = {
        $sum: {
          $cond: [{ $eq: [{ $ifNull: [field + 'lease', null] }, building.lease ?? null] }, field + name, 0],
        },
      }
    }
  }
  const [total] = await db
    .collection(collection)
    .aggregate([
      { $match: { $or: ids.map((id) => ({ ['passes.p' + id]: { $exists: true } })) } },
      { $group: group },
    ])
    .toArray()
  for (const id of ids)
    stats[id] = {
      visits: total?.['visits' + id] ?? 0,
      units: total?.['units' + id] ?? 0,
      week: total?.['week' + id] ?? 0,
    }
  return { buildings: route, stats }
}
