import { randomInt } from 'node:crypto'
import { bonusStars } from '@/lib/starRewards'
import { starProgress } from './rewards'
import {
  restoreLook, ownedCards, drawPrice, cardById, CARDS, drawCards, wear, DRAW_PRICE,
  type StoredLook, type CardId, type BeastState,
} from '@/lib/starBeast'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { authoritiesByUser } from '@server/influence/ledger'
import { fail } from '@server/errors'
import {
  normalizePixelPet, petGrowth, publicPet, petOrder, petQuote, petWallet,
  type PetAdoption, type PetUnlock, type PixelPetState, type PublicPet,
} from '@/lib/pixelPet'

type Draw = { single?: true; requestId: string; card: CardId; price: number; createdAt: string }

type PetDoc = Partial<PixelPetState> & {
  beast?: StoredLook
  revision?: number
  draws?: Draw[]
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
  if (!row?.breed) return []
  return row.wardrobe ?? petQuote(normalizePixelPet(row), []).items.map(({ id }) => ({ id, price: 0, createdAt: row.updatedAt }))
}

// Users who already had a pet keep that companion as their free first claim.
function adoptions(row: PetDoc | null): PetAdoption[] {
  if (!row?.breed) return []
  return row.adoptions ?? [{ breed: normalizePixelPet(row).breed, price: 0, createdAt: row.updatedAt }]
}

async function countEarnedStars(userId: string) {
  const db = await getDb()
  return db.collection('industry_events').countDocuments({ starOwnerId: userId, deletedAt: { $exists: false } })
}

function balance(row: PetDoc | null, earned: number) {
  const wallet = petWallet(earned, unlocks(row), adoptions(row))
  wallet.spent += (row?.draws ?? []).reduce((sum, draw) => sum + draw.price, 0)
  wallet.available = Math.max(0, earned - wallet.spent)
  return wallet
}

async function petStats(userId: string) {
  const db = await getDb()
  const scores = authoritiesByUser(db, [userId]).then(totals=>totals.get(userId)??0)
  const [influence, earned, progress] = await Promise.all([
    scores, countEarnedStars(userId), scores.then(value=>starProgress(userId,new Date(),value)),
  ])
  return { influence, earned: earned + bonusStars(progress) }
}

export async function getPetWallet(userId: string, earned?: number, rewards?: number) {
  const [row, total, extra] = await Promise.all([
    collection().then(col => col.findOne({ userId })),
    earned ?? countEarnedStars(userId), rewards ?? starProgress(userId).then(bonusStars),
  ])
  return balance(row, total + extra)
}

async function readPet(userId: string) {
  const [row, { influence, earned }] = await Promise.all([
    (await collection()).findOne({ userId }),
    petStats(userId),
  ])
  const wardrobe = unlocks(row)
  const claimed = adoptions(row)
  const state = { pet: row ? normalizePixelPet(row) : null, influence, wallet: balance(row, earned) }
  return { state, wardrobe, claimed, row }
}

export async function getUserPet(userId: string) {
  return (await readPet(userId)).state
}

// Keep the balance, look and recorded debits on the same snapshot. Only the
// authenticated admin detail API needs individual transactions.
export async function getAdminPet(userId: string) {
  const { state, wardrobe, claimed, row } = await readPet(userId)
  const purchases = [...claimed, ...wardrobe, ...(row?.draws ?? []).map(({ card, createdAt, price }) => ({ card, price, createdAt }))].filter(item => item.price > 0)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
  return { ...state, beast: row?.beast && restoreLook(row.beast), purchases }
}

export async function getAuthorPets(userIds: string[]): Promise<Map<string, PublicPet>> {
  const ids = [...new Set(userIds.filter(Boolean))]
  if (!ids.length || !mongoEnabled()) return new Map()
  const rows = await (await collection()).find(
    { userId: { $in: ids } },
    { projection: { _id: 0, userId: 1, breed: 1, outfit: 1, accessory: 1, level: 1, evolution: 1, beast: 1 } },
  ).toArray()
  const scores = await authoritiesByUser(await getDb(), rows.map(row => row.userId))
  return new Map(rows.map((row) => [row.userId, { ...publicPet(row, scores.get(row.userId)), ...(row.beast && { beast: restoreLook(row.beast) }) }]))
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
    const wallet = balance(row, earned)
    const { items, total, adoptionPrice, payment } = petOrder(pet, wallet)
    if (payment && !purchase) fail(403, adoptionPrice !== undefined ? '请先认领这只宠物' : '请先购买试穿中的服饰')
    // A lost response can be retried without charging or replacing a newer look.
    if (purchase && !payment && row) return { pet: normalizePixelPet(row), influence, wallet }
    if (purchase && (purchase.expectedPrice !== total || purchase.adoptionPrice !== adoptionPrice)) {
      fail(409, '价格或已认领的宠物已变化，请重新确认')
    }
    if (total > wallet.available) fail(409, '可用火花不足')

    const updatedAt = new Date().toISOString()
    const wardrobe = [...previous, ...items.map(({ id, price }) => ({ id, price, createdAt: updatedAt }))]
    const claimed = adoptionPrice === undefined ? companions : [...companions, { breed, price: adoptionPrice, createdAt: updatedAt }]
    const fields = { species, breed, outfit, accessory, evolution, updatedAt, wardrobe, adoptions: claimed }
    // Debit, item ownership and equipped look share one document. A racing
    // buyer must re-quote against the new ledger, even on the first purchase.
    if (row) {
      const result = await col.updateOne(
        {
          _id: row._id, userId, revision: row.revision ?? { $exists: false },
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
    return { pet: normalizePixelPet({ ...row, ...fields }), influence, wallet: balance({ ...row, ...fields, userId }, earned) }
  }
  fail(409, '衣柜更新中，请稍后重试')
}


function beastView(userId: string, row: PetDoc | null, earned: number, influence: number): BeastState {
  return {
    userId, influence, active: !!row, look: restoreLook(row?.beast),
    owned: ownedCards(row?.draws),
    available: balance(row, earned).available,
    revision: row?.revision ?? 0,
  }
}

export async function getBeast(userId: string) {
  const [row, stats] = await Promise.all([(await collection()).findOne({ userId }), petStats(userId)])
  return beastView(userId, row, stats.earned, stats.influence)
}

export type BeastCommand = {
  revision?: unknown
  requestId?: unknown
  count?: unknown
  expectedPrice?: unknown
  slot?: unknown
  card?: unknown
  variant?: unknown
}

// One atomic write publishes the look, ownership and debit. A retried draw
// recovers its original card, even after the user has equipped something else.
export async function changeBeast(userId: string, cmd: BeastCommand, draw: boolean): Promise<BeastState> {
  const col = await collection()
  const requestId = cmd.requestId
  const count = cmd.count === undefined ? 1 : cmd.count
  if (count !== 1 && count !== 10) fail(400, '仅支持单抽或十连')
  const card = cardById(cmd.card)
  if (draw) {
    if (cmd.slot !== undefined || cmd.card !== undefined || cmd.variant !== undefined) fail(400, '已改为全池随机，请刷新后开包')
    if (typeof requestId !== 'string' || !/^[a-zA-Z0-9-]{16,64}$/.test(requestId)) {
      fail(400, '请提供有效请求编号')
    }
  } else if (!card) fail(400, '无效部件')
  else if (cmd.variant !== undefined) fail(400, '每款已独立成卡，请刷新后选择卡片')

  for (let i = 0; i < 3; i++) {
    const [row, { earned, influence }] = await Promise.all([col.findOne({ userId }), petStats(userId)])
    const state = beastView(userId, row, earned, influence)
    const receipt = draw && row?.draws?.filter(item => item.requestId === requestId)
    if (receipt && receipt.length) {
      if (count !== receipt.length) fail(409, '请求编号已使用')
      return { ...state, drawn: receipt[0].card, batch: receipt.map(item => item.card) }
    }
    if (cmd.revision !== state.revision) fail(409, '卡册已更新，请重新确认')
    const updatedAt = new Date().toISOString()
    const revision = state.revision + 1
    const draws = [...(row?.draws ?? [])]
    let beast = state.look
    let batch: CardId[] | undefined
    if (draw) {
      const price = drawPrice(state.owned,count)
      if (cmd.expectedPrice !== price) fail(409, '抽卡价格已变化，请重新确认')
      if (CARDS.length-state.owned.length<count) fail(409, count===10?'剩余卡片不足十张':'全部卡片已经集齐')
      if (state.available < price) fail(409, '可用火花不足')
      batch=drawCards(state.owned,count,total=>randomInt(total))
      batch.forEach((id,index)=>draws.push({single:true,requestId:requestId as string,card:id,
        price:index ? DRAW_PRICE : drawPrice(state.owned),createdAt:updatedAt}))
    } else if (card) {
      if (!state.owned.includes(card.id)) fail(403, '尚未获得这张卡')
      beast = wear(state.look, card)
    }
    const fields = { beast, draws, revision, updatedAt }
    if (row) {
      const saved = await col.updateOne({
        _id: row._id, revision: row.revision ?? { $exists: false },
        wardrobe: row.wardrobe ?? { $exists: false }, adoptions: row.adoptions ?? { $exists: false },
      }, { $set: fields })
      if (!saved.matchedCount) continue
    } else {
      try {
        await col.insertOne({ userId, ...fields })
      } catch (error) {
        if ((error as { code?: number }).code === 11000) continue
        throw error
      }
    }
    return { ...beastView(userId, { ...row, userId, ...fields }, earned, influence), drawn:batch?.[0], batch }
  }
  fail(409, '卡册更新中，请稍后再试')
}
