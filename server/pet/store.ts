import { getDb, mongoEnabled } from '@server/db/mongo'
import { authoritiesByUser } from '@server/influence/ledger'
import { fail } from '@server/errors'
import {
  normalizePixelPet, petGrowth, publicPet, petOrder, petQuote, petWallet,
  type PetAdoption, type PetUnlock, type PixelPetState, type PublicPet,
} from '@/lib/pixelPet'

type PetDoc = PixelPetState & {
  userId: string
  updatedAt: string
  wardrobe?: PetUnlock[]
  adoptions?: PetAdoption[]
}

async function collection() {
  const db = await getDb()
  return db.collection<PetDoc>('user_pets')
}

// Only a pre-shop look already stored on the server qualifies. Persist the
// grant on the first write, including when changing back to a free outfit.
function unlocks(row: PetDoc | null): PetUnlock[] {
  if (!row) return []
  return row.wardrobe ?? petQuote(row, []).items.map(({ id }) => ({ id, price: 0, createdAt: row.updatedAt }))
}

// Users who already had a pet keep that companion as their free first claim.
function adoptions(row: PetDoc | null): PetAdoption[] {
  if (!row) return []
  return row.adoptions ?? [{ breed: normalizePixelPet(row).breed, price: 0, createdAt: row.updatedAt }]
}

async function countEarnedStars(userId: string) {
  const db = await getDb()
  return db.collection('industry_events').countDocuments({ starOwnerId: userId, deletedAt: { $exists: false } })
}

async function petStats(userId: string) {
  const db = await getDb()
  const [scores, earned] = await Promise.all([
    authoritiesByUser(db, [userId]),
    countEarnedStars(userId),
  ])
  return { influence: scores.get(userId) ?? 0, earned }
}

export async function getPetWallet(userId: string, earned?: number) {
  const [row, total] = await Promise.all([
    collection().then(col => col.findOne({ userId })),
    earned ?? countEarnedStars(userId),
  ])
  return petWallet(total, unlocks(row), adoptions(row))
}

async function readPet(userId: string) {
  const [row, { influence, earned }] = await Promise.all([
    (await collection()).findOne({ userId }),
    petStats(userId),
  ])
  const wardrobe = unlocks(row)
  const claimed = adoptions(row)
  const state = { pet: row ? normalizePixelPet(row) : null, influence, wallet: petWallet(earned, wardrobe, claimed) }
  return { state, wardrobe, claimed }
}

export async function getUserPet(userId: string) {
  return (await readPet(userId)).state
}

// Keep the balance, look and recorded debits on the same snapshot. Only the
// authenticated admin detail API needs individual transactions.
export async function getAdminPet(userId: string) {
  const { state, wardrobe, claimed } = await readPet(userId)
  const purchases = [...claimed, ...wardrobe].filter(item => item.price > 0)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
  return { ...state, purchases }
}

export async function getAuthorPets(userIds: string[]): Promise<Map<string, PublicPet>> {
  const ids = [...new Set(userIds.filter(Boolean))]
  if (!ids.length || !mongoEnabled()) return new Map()
  const rows = await (await collection()).find(
    { userId: { $in: ids } },
    { projection: { _id: 0, userId: 1, breed: 1, outfit: 1, accessory: 1, level: 1, evolution: 1 } },
  ).toArray()
  const scores = await authoritiesByUser(await getDb(), rows.map(row => row.userId))
  return new Map(rows.map((row) => [row.userId, publicPet(row, scores.get(row.userId))]))
}

export async function saveUserPet(userId: string, input: unknown, purchase?: { expectedPrice: unknown; adoptionPrice?: unknown }) {
  const pet = normalizePixelPet(input)
  const { species, breed, outfit, accessory, evolution } = pet
  const raw = input as Partial<PixelPetState> | null
  if (!raw || raw.breed !== breed || raw.outfit !== outfit || raw.accessory !== accessory) {
    fail(400, '无效的宠物或服饰')
  }
  if (purchase && (!Number.isSafeInteger(purchase.expectedPrice) || Number(purchase.expectedPrice) < 0)) {
    fail(400, '请确认购买金额')
  }
  const col = await collection()
  for (let attempt = 0; attempt < 4; attempt++) {
    const [row, { influence, earned }] = await Promise.all([col.findOne({ userId }), petStats(userId)])
    if (evolution !== 'auto' && petGrowth(influence, evolution).current.id !== evolution) {
      fail(400, '影响力不足，尚未解锁该形态')
    }
    const previous = unlocks(row)
    const companions = adoptions(row)
    const wallet = petWallet(earned, previous, companions)
    const { items, total, adoptionPrice, payment } = petOrder(pet, wallet)
    if (payment && !purchase) fail(403, adoptionPrice !== undefined ? '请先认领这只宠物' : '请先购买试穿中的服饰')
    // A lost response can be retried without charging or replacing a newer look.
    if (purchase && !payment && row) return { pet: normalizePixelPet(row), influence, wallet }
    if (purchase && (purchase.expectedPrice !== total || purchase.adoptionPrice !== adoptionPrice)) {
      fail(409, '价格或已认领的宠物已变化，请重新确认')
    }
    if (total > wallet.available) fail(409, '可用 Star 不足')

    const updatedAt = new Date().toISOString()
    const wardrobe = [...previous, ...items.map(({ id, price }) => ({ id, price, createdAt: updatedAt }))]
    const claimed = adoptionPrice === undefined ? companions : [...companions, { breed, price: adoptionPrice, createdAt: updatedAt }]
    const fields = { species, breed, outfit, accessory, evolution, updatedAt, wardrobe, adoptions: claimed }
    // Debit, item ownership and equipped look share one document. A racing
    // buyer must re-quote against the new ledger, even on the first purchase.
    if (row) {
      const result = await col.updateOne(
        {
          _id: row._id, userId,
          wardrobe: row.wardrobe ?? { $exists: false },
          adoptions: row.adoptions ?? { $exists: false },
        },
        { $set: fields },
      )
      if (!result.matchedCount) continue
    } else {
      try {
        await col.insertOne({ userId, ...fields, xp: 0, level: 1 })
      } catch (error) {
        if ((error as { code?: number }).code === 11000) continue
        throw error
      }
    }
    return { pet: normalizePixelPet({ ...row, ...fields }), influence, wallet: petWallet(earned, wardrobe, claimed) }
  }
  fail(409, '衣柜更新中，请稍后重试')
}
