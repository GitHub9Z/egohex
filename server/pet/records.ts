import { getDb } from '@server/db/mongo'
import type { PetAdoption, PetUnlock, PixelPetState } from '@/lib/pixelPet'
import type { StoredLook, CardId } from '@/lib/starBeast'
import type { JetSet } from '@/lib/jetSets'

import type { RideId } from '@/lib/jetMounts'
type Receipt = { requestId: string; price: number; createdAt: string }
type Draw = Receipt & { single?: true; card: CardId }
type Pack = Receipt & { items: JetSet[]; bonus?: RideId[] }
export type Pending = { listingId: string; seller: string; setId: string; price: number }
type Purchase = Omit<Pending, 'seller'> & { createdAt: string }
type Sale = Purchase & { buyer: string; item: JetSet }
export type PetDoc = Partial<PixelPetState> & {
  userId: string
  updatedAt: string
  showOnBlog?: boolean
  beast?: StoredLook
  revision?: number
  draws?: Draw[]
  packs?: Pack[]
  ride?: RideId
  // Pre-milestone purchases cost run coins and must never debit sparks.
  ridePurchases?: { ride: RideId; price: number; createdAt: string }[]
  sparkRides?: { ride: RideId; price: number; createdAt: string }[]
  scenes?: Draw[]
  sets?: JetSet[]
  equipped?: string | null
  pending?: Pending
  sales?: Sale[]
  purchases?: Purchase[]
  wardrobe?: PetUnlock[]
  adoptions?: PetAdoption[]
  coursePurchases?: { courseId: string; authorId: string; price: number; createdAt: string }[]
  courseSales?: { courseId: string; buyerId: string; price: number; createdAt: string }[]
}
export async function collection() {
  return (await getDb()).collection<PetDoc>('user_pets')
}

export async function allocateIds(count: number) {
  const counters = (await getDb()).collection<{ _id: string; last: number }>('pet_serials')
  const record = await counters.findOneAndUpdate(
    { _id: 'jet' },
    { $inc: { last: count } },
    { upsert: true, returnDocument: 'after' },
  )
  const start = record!.last - count + 1
  return (i: number) => String(start + i).padStart(7, '0')
}

// Also works on a standalone MongoDB. One buyer reservation, then one
// conditional sale, then one delivery. The original listing id is never reused.
// A retry after any interrupted write can resume from the persisted reservation.
export async function settle(buyer: string, pending: Pending) {
  const col = await collection()
  const { listingId, setId, seller, price } = pending
  const offer = { id: setId, 'listing.id': listingId, 'listing.price': price }
  const source = await col.findOne({ userId: seller, sets: { $elemMatch: offer } }, { projection: { 'sets.$': 1 } })
  const item = source?.sets?.[0]
  if (item) {
    const createdAt = new Date().toISOString()
    const delivery: JetSet = {
      id: item.id,
      tier: item.tier,
      mintedAt: item.mintedAt,
      parts: item.parts,
      transfers: item.transfers + 1,
    }
    // The credit and removal are indivisible. A lost race can only have
    // produced a receipt for one buyer, or the seller cancelled this listing.
    await col.updateOne(
      { userId: seller, sets: { $elemMatch: offer } },
      {
        $pull: { sets: { id: setId } },
        $push: { sales: { listingId, setId, price, createdAt, buyer, item: delivery } },
        $inc: { revision: 1 },
        $set: { updatedAt: createdAt },
      },
    )
  }
  const sold = await col.findOne(
    { userId: seller, sales: { $elemMatch: { listingId, buyer, setId, price } } },
    { projection: { 'sales.$': 1 } },
  )
  const sale = sold?.sales?.[0]
  await col.updateOne(
    { userId: buyer, 'pending.listingId': listingId },
    {
      $unset: { pending: '' },
      $inc: { revision: 1 },
      $set: { updatedAt: new Date().toISOString() },
      ...(sale && { $push: { sets: sale.item, purchases: { listingId, setId, price, createdAt: sale.createdAt } } }),
    },
  )
}

export async function readRecord(userId: string) {
  const col = await collection()
  const row = await col.findOne({ userId })
  if (!row?.pending) return row
  await settle(userId, row.pending)
  return col.findOne({ userId })
}
