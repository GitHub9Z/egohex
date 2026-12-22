import { restoreLook, type StoredLook } from '@/lib/starBeast'
import { getDb, mongoEnabled } from '@server/db/mongo'
import type { PetMetrics } from '@/types/admin'
import { beastOnly, registered, trackedUser } from './activity'

type Totals = Omit<PetMetrics, 'accounts' | 'recent'>
type PetReport = {
  totals: Totals[]
  recent: { beast: StoredLook; userId: string; name: string; nickname?: string; spent: number; updatedAt: string }[]
}

const empty: Totals = { owners: 0, buyers: 0, drawSpend: 0, rideSpend: 0, marketSpend: 0 }

export async function petMetrics(): Promise<PetMetrics> {
  if (!mongoEnabled()) return { ...empty, accounts: 0, recent: [] }
  const db = await getDb()
  const [accounts, [report]] = await Promise.all([
    db.collection('users').countDocuments({ id: trackedUser }),
    db.collection('user_pets').aggregate<PetReport>([
      { $match: { userId: trackedUser } },
      ...beastOnly,
      { $project: { userId: 1, beast: 1, updatedAt: 1, rideCost: 1, marketCost: 1, drawCost: 1, spent: 1 } },
      ...registered('userId'),
      { $facet: {
        totals: [
          { $group: {
            _id: null, owners: { $sum: 1 },
            buyers: { $sum: { $cond: [{ $gt: ['$spent', 0] }, 1, 0] } },
            rideSpend: { $sum: '$rideCost' },
            marketSpend: { $sum: '$marketCost' },
            drawSpend: { $sum: '$drawCost' },
          } },
          { $unset: '_id' },
        ],
        recent: [
          { $match: { beast: { $type: 'object' } } },
          { $sort: { updatedAt: -1, userId: 1 } }, { $limit: 12 },
          { $lookup: { from: 'user_cards', localField: 'userId', foreignField: 'userId', as: 'card',
            pipeline: [{ $project: { displayName: 1 } }] } },
          { $project: { _id: 0, userId: 1, beast: 1,
            name: '$account.displayName', nickname: { $first: '$card.displayName' }, spent: 1, updatedAt: 1 } },
        ],
      } },
    ]).toArray(),
  ])
  const recent = report.recent.map(row => ({
    beast: restoreLook(row.beast), displayName: row.nickname || row.name || '', userId: row.userId,
    spent: row.spent, updatedAt: row.updatedAt,
  }))
  return { accounts, ...(report.totals[0] ?? empty), recent }
}
