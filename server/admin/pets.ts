import { restoreLook, type StoredLook } from '@/lib/starBeast'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { authoritiesByUser } from '@server/influence/ledger'
import { publicPet } from '@/lib/pixelPet'
import type { PetMetrics } from '@/types/admin'
import { registered, trackedUser } from './activity'

type Totals = Omit<PetMetrics, 'accounts' | 'breeds' | 'items' | 'recent'>
type PetReport = {
  totals: Totals[]
  breeds: PetMetrics['breeds']
  items: PetMetrics['items']
  recent: { beast?: StoredLook; userId: string; name: string; nickname?: string; spent: number; updatedAt: string }[]
}

const empty: Totals = { owners: 0, adoptions: 0, buyers: 0, adoptionSpend: 0, wardrobeSpend: 0, drawSpend: 0, rideSpend: 0, marketSpend: 0 }

/** 旧版宠物没有认领账本，按免费首只计。每笔取实付价，避免用现价重算。 */
export async function petMetrics(): Promise<PetMetrics> {
  if (!mongoEnabled()) return { ...empty, accounts: 0, breeds: [], items: [], recent: [] }
  const db = await getDb()
  const [accounts, [report]] = await Promise.all([
    db.collection('users').countDocuments({ id: trackedUser }),
    db.collection('user_pets').aggregate<PetReport>([
      { $match: { userId: trackedUser, $or: [{ beast: { $exists: true } }, { breed: { $exists: true } }, { 'purchases.0': { $exists: true } }, { 'sparkRides.0': { $exists: true } }] } },
      ...registered('userId'),
      { $set: {
        rideCost: { $sum: '$sparkRides.price' },
        marketCost: { $sum: '$purchases.price' },
        beast: { $ifNull: ['$beast', { $cond: ['$breed', '$REMOVE', {}] }] },
        drawCost: { $add: [{ $sum: '$draws.price' }, { $sum: '$packs.price' }, { $sum: '$scenes.price' }] }, adoptionCost: { $sum: '$adoptions.price' }, wardrobeCost: { $sum: '$wardrobe.price' },
        adopted: { $max: [1, { $size: { $ifNull: ['$adoptions', []] } }] },
      } },
      { $set: { spent: { $add: ['$adoptionCost', '$wardrobeCost', '$drawCost', '$rideCost', '$marketCost'] } } },
      { $facet: {
        totals: [
          { $group: {
            _id: null, owners: { $sum: 1 }, adoptions: { $sum: '$adopted' },
            buyers: { $sum: { $cond: [{ $gt: ['$spent', 0] }, 1, 0] } },
            rideSpend: { $sum: '$rideCost' },
            marketSpend: { $sum: '$marketCost' },
            drawSpend: { $sum: '$drawCost' }, adoptionSpend: { $sum: '$adoptionCost' }, wardrobeSpend: { $sum: '$wardrobeCost' },
          } },
          { $unset: '_id' },
        ],
        breeds: [
          { $match: { beast: { $exists: false } } },
          { $group: { _id: '$breed', n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } },
          { $project: { id: '$_id', n: 1, _id: 0 } },
        ],
        items: [
          { $unwind: '$wardrobe' }, { $match: { 'wardrobe.price': { $gt: 0 } } },
          { $group: { _id: '$wardrobe.id', n: { $sum: 1 }, spent: { $sum: '$wardrobe.price' } } },
          { $sort: { n: -1, spent: -1, _id: 1 } },
          { $project: { id: '$_id', n: 1, spent: 1, _id: 0 } },
        ],
        recent: [
          { $sort: { updatedAt: -1, userId: 1 } }, { $limit: 12 },
          { $lookup: { from: 'user_cards', localField: 'userId', foreignField: 'userId', as: 'card',
            pipeline: [{ $project: { displayName: 1 } }] } },
          { $project: { _id: 0, userId: 1, beast: 1, breed: 1, outfit: 1, accessory: 1, evolution: 1, level: 1,
            name: '$account.displayName', nickname: { $first: '$card.displayName' }, spent: 1, updatedAt: 1 } },
        ],
      } },
    ]).toArray(),
  ])
  const scores = await authoritiesByUser(db, report.recent.map(r => r.userId))
  const recent = report.recent.map(row => {
    const pet = { ...publicPet(row, scores.get(row.userId)), beast: row.beast && restoreLook(row.beast) }
    return { pet, breed: pet.breed, displayName: row.nickname || row.name || '', userId: row.userId,
      spent: row.spent, updatedAt: row.updatedAt }
  })
  return { accounts, ...(report.totals[0] ?? empty), recent, items: report.items, breeds: report.breeds }
}
