import { getDb } from '@server/db/mongo'
import { TRACKS, type TrackRecord } from '@/lib/jetRun'
import type { SparkEntry } from '@/lib/starRewards'

export type MapBest = { meters: number; at: Date }
export type RecordShare = { holder: string; track: number; units: number; at: string }

// Sort before the lookup so each track can walk its own index, skipping closed accounts.
// The ID is a deterministic tiebreaker only when both scores arrived in the same ms.
export async function trackRecords(userId: string) {
  const db = await getDb()
  const leaders = await Promise.all(
    TRACKS.map(async (_, i) => {
      const key = 'mapBests.t' + i
      return db
        .collection('star_progress')
        .aggregate<{ _id: string; meters: number }>([
          { $match: { [key + '.meters']: { $gt: 0 } } },
          { $sort: { [key + '.meters']: -1, [key + '.at']: 1, _id: 1 } },
          { $project: { meters: '$' + key + '.meters' } },
          {
            $lookup: {
              from: 'users',
              localField: '_id',
              foreignField: 'id',
              as: 'account',
              pipeline: [{ $match: { deactivatedAt: { $exists: false } } }, { $project: { _id: 1 } }],
            },
          },
          { $match: { 'account.0': { $exists: true } } },
          { $limit: 1 },
          { $project: { meters: 1 } },
        ])
        .next()
    }),
  )
  const holders = leaders.map((r) => r?._id ?? null)
  const ids = holders.filter((id): id is string => !!id)
  const cards = ids.length
    ? await db
        .collection<{ userId: string; displayName?: string }>('user_cards')
        .find({ userId: { $in: ids } }, { projection: { userId: 1, displayName: 1 } })
        .toArray()
    : []
  const names = new Map(cards.map((c) => [c.userId, c.displayName?.trim()]))
  const records = leaders.map((r): TrackRecord | null =>
    r
      ? {
          meters: r.meters,
          name: names.get(r._id) || '玩家',
          mine: r._id === userId,
        }
      : null,
  )
  return { holders, records }
}

// The paying run and its holder credit live in the same atomic write, including
// on standalone MongoDB. A transfer stays payable even after a change of leader.
export async function mapIncome(userId: string): Promise<SparkEntry[]> {
  const db = await getDb()
  const match = { 'recordShares.holder': userId }
  const rows = await db
    .collection('star_progress')
    .aggregate<{ _id: number; units: number; at: string }>([
      { $match: match },
      { $project: { recordShares: 1 } },
      { $unwind: '$recordShares' },
      { $match: match },
      {
        $group: {
          _id: '$recordShares.track',
          units: { $sum: '$recordShares.units' },
          at: { $max: '$recordShares.at' },
        },
      },
      { $sort: { _id: 1 } },
    ])
    .toArray()
  return rows.map(({ _id, units, at }) => ({
    title: TRACKS[_id].name + ' · 纪录分成（累计）',
    amount: units / 10000,
    at,
  }))
}
