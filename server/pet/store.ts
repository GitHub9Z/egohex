import { randomInt } from 'node:crypto'
import { bonusStars, roundSparks } from '@/lib/starRewards'
import { starProgress } from './rewards'
import { restoreLook, ownedCards, cardById, wear, STARTER } from '@/lib/starBeast'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { authoritiesByUser } from '@server/influence/ledger'
import { fail } from '@server/errors'
import {
  normalizePixelPet,
  petGrowth,
  publicPet,
  petOrder,
  petQuote,
  petWallet,
  type PetAdoption,
  type PetUnlock,
  type PixelPetState,
  type PublicPet,
} from '@/lib/pixelPet'

import { earnedSkins, rideById, rollRides, type RideId } from '@/lib/jetMounts'
import {
  drawPrice,
  drawSets,
  combinationKey,
  type Parts,
  setLook,
  SCENE_PRICES,
  type BeastState,
  type JetSet,
} from '@/lib/jetSets'
import { collection, readRecord, allocateIds, type PetDoc } from './records'

// Only a pre-shop look already stored on the server qualifies. Persist the
// grant on the first write, including when changing back to a free outfit.
function unlocks(row: PetDoc | null): PetUnlock[] {
  if (!row?.breed) return []
  return (
    row.wardrobe ??
    petQuote(normalizePixelPet(row), []).items.map(({ id }) => ({ id, price: 0, createdAt: row.updatedAt }))
  )
}

// Users who already had a pet keep that companion as their free first claim.
function adoptions(row: PetDoc | null): PetAdoption[] {
  if (!row?.breed) return []
  return row.adoptions ?? [{ breed: normalizePixelPet(row).breed, price: 0, createdAt: row.updatedAt }]
}

async function countEarnedStars(userId: string) {
  const db = await getDb()
  const [row] = await db
    .collection('industry_events')
    .aggregate<{ total: number }>([
      { $match: { starOwnerId: userId, deletedAt: { $exists: false } } },
      { $group: { _id: null, total: { $sum: { $ifNull: ['$firstReportSparks', 1] } } } },
    ])
    .toArray()
  return row?.total ?? 0
}

function balance(row: PetDoc | null, earned: number) {
  const sum = (rows?: { price: number }[]) => rows?.reduce((total, r) => total + r.price, 0) ?? 0
  const sold = sum(row?.sales) + sum(row?.courseSales),
    bought = sum(row?.purchases)
  const wallet = petWallet(roundSparks(earned + sold), unlocks(row), adoptions(row))
  wallet.spent +=
    sum(row?.draws) +
    sum(row?.packs) +
    sum(row?.scenes) +
    sum(row?.sparkRides) +
    bought +
    sum(row?.coursePurchases) +
    (row?.pending?.price ?? 0)
  wallet.available = Math.max(0, roundSparks(wallet.earned - wallet.spent))
  return { ...wallet, ...(sold || bought ? { market: { sold, bought } } : {}) }
}

async function petStats(userId: string) {
  const db = await getDb()
  const scores = authoritiesByUser(db, [userId]).then((totals) => totals.get(userId) ?? 0)
  const [influence, earned, progress, run] = await Promise.all([
    scores,
    countEarnedStars(userId),
    scores.then((value) => starProgress(userId, new Date(), value)),
    db
      .collection<{ _id: string; runCoins?: number }>('star_progress')
      .findOne({ _id: userId }, { projection: { runCoins: 1 } }),
  ])
  return {
    influence,
    earned: earned + bonusStars(progress),
    coins: run?.runCoins ?? 0,
    mapIncome: progress.mapIncome?.reduce((n, entry) => n + entry.amount, 0) ?? 0,
    careers: progress.careers,
    unclaimed: progress.pending.length,
  }
}

export async function getPetWallet(userId: string, earned?: number, rewards?: number) {
  const [row, total, extra] = await Promise.all([
    readRecord(userId),
    earned ?? countEarnedStars(userId),
    rewards ?? starProgress(userId).then(bonusStars),
  ])
  const wallet = balance(row, total + extra)
  if (!wallet.market) return wallet
  const recent = [
    ...(row?.sales ?? []).slice(-10).map(({ setId, price, createdAt }) => ({ setId, delta: price, createdAt })),
    ...(row?.purchases ?? [])
      .slice(-10)
      .map(({ setId, price, createdAt }) => ({ setId, delta: -price, createdAt })),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 10)
  return { ...wallet, market: { ...wallet.market, recent } }
}

async function readPet(userId: string) {
  const [row, { influence, earned }] = await Promise.all([readRecord(userId), petStats(userId)])
  const state = {
    pet: row?.breed || row?.beast ? normalizePixelPet(row) : null,
    influence,
    wallet: balance(row, earned),
  }
  return { state, row }
}

export async function getUserPet(userId: string) {
  return (await readPet(userId)).state
}

// Keep the balance, look and recorded debits on the same snapshot. Only the
// authenticated admin detail API needs individual transactions.
export async function getAdminPet(userId: string) {
  const { state, row } = await readPet(userId)
  const purchases = [
    ...[...(row?.draws ?? []), ...(row?.scenes ?? [])].map(({ card, createdAt, price }) => ({
      card,
      price,
      createdAt,
    })),
    ...(row?.packs ?? []).map(({ items, createdAt, price }) => ({
      label: '套装开包 × ' + items.length,
      createdAt,
      price,
    })),
    ...(row?.sparkRides ?? []).map(({ ride, createdAt, price }) => ({
      label: '坐骑皮肤 · ' + (rideById(ride)?.name ?? ride),
      createdAt,
      price,
    })),
    ...(row?.purchases ?? []).map(({ setId, createdAt, price }) => ({
      label: '市场购入 #' + setId,
      createdAt,
      price,
    })),
    ...(row?.coursePurchases ?? []).map(({ courseId, createdAt, price }) => ({
      label: '课程解锁 · ' + courseId,
      createdAt,
      price,
    })),
  ]
    .filter((item) => item.price > 0)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
  // 余额按完整账本计算，运营明细和消费汇总只列出小喷友交易。
  const { available, earned } = state.wallet
  return {
    influence: state.influence,
    wallet: { available, earned, spent: purchases.reduce((sum, entry) => sum + entry.price, 0) },
    beast: row?.beast ? restoreLook(row.beast) : purchases.length ? STARTER : null,
    purchases,
  }
}

export async function getAuthorPets(userIds: string[]): Promise<Map<string, PublicPet>> {
  const ids = [...new Set(userIds.filter(Boolean))]
  if (!ids.length || !mongoEnabled()) return new Map()
  const rows = await (await collection())
    .find(
      {
        userId: { $in: ids },
        showOnBlog: { $ne: false },
        $or: [{ breed: { $exists: true } }, { beast: { $exists: true } }],
      },
      {
        projection: {
          _id: 0,
          userId: 1,
          breed: 1,
          outfit: 1,
          accessory: 1,
          level: 1,
          evolution: 1,
          beast: 1,
          ride: 1,
        },
      },
    )
    .toArray()
  const scores = await authoritiesByUser(
    await getDb(),
    rows.map((row) => row.userId),
  )
  return new Map(
    rows.map((row) => [
      row.userId,
      {
        ...publicPet(row, scores.get(row.userId)),
        ...(row.ride && { ride: row.ride }),
        ...(row.beast && { beast: restoreLook(row.beast) }),
      },
    ]),
  )
}

export async function saveUserPet(
  userId: string,
  input: unknown,
  purchase?: { expectedPrice: unknown; adoptionPrice?: unknown },
) {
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
    const [row, { influence, earned }] = await Promise.all([readRecord(userId), petStats(userId)])
    if (evolution !== 'auto' && petGrowth(influence, evolution).current.id !== evolution) {
      fail(400, '影响力不足，尚未解锁该形态')
    }
    const previous = unlocks(row)
    const companions = adoptions(row)
    const wallet = balance(row, earned)
    const { items, total, adoptionPrice, payment } = petOrder(pet, wallet)
    if (payment && !purchase)
      fail(403, adoptionPrice !== undefined ? '请先认领这只宠物' : '请先购买试穿中的服饰')
    // A lost response can be retried without charging or replacing a newer look.
    if (purchase && !payment && row) return { pet: normalizePixelPet(row), influence, wallet }
    if (purchase && (purchase.expectedPrice !== total || purchase.adoptionPrice !== adoptionPrice)) {
      fail(409, '价格或已认领的宠物已变化，请重新确认')
    }
    if (total > wallet.available) fail(409, '可用火花不足')

    const updatedAt = new Date().toISOString()
    const wardrobe = [...previous, ...items.map(({ id, price }) => ({ id, price, createdAt: updatedAt }))]
    const claimed =
      adoptionPrice === undefined
        ? companions
        : [...companions, { breed, price: adoptionPrice, createdAt: updatedAt }]
    const fields = { species, breed, outfit, accessory, evolution, updatedAt, wardrobe, adoptions: claimed }
    // Debit, item ownership and equipped look share one document. A racing
    // buyer must re-quote against the new ledger, even on the first purchase.
    if (row) {
      const result = await col.updateOne(
        {
          _id: row._id,
          userId,
          revision: row.revision ?? { $exists: false },
          wardrobe: row.wardrobe ?? { $exists: false },
          adoptions: row.adoptions ?? { $exists: false },
        },
        { $set: fields, $inc: { revision: 1 } },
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
    return {
      pet: normalizePixelPet({ ...row, ...fields }),
      influence,
      wallet: balance({ ...row, ...fields, userId }, earned),
    }
  }
  fail(409, '衣柜更新中，请稍后重试')
}

function beastView(
  userId: string,
  row: PetDoc | null,
  earned: number,
  influence: number,
  coins: number,
  careers: string[],
  unclaimed: number,
): BeastState {
  return {
    userId,
    influence,
    active: !!(row?.beast || row?.breed) && row?.showOnBlog !== false,
    look: restoreLook(row?.beast),
    owned: ownedCards([...(row?.draws ?? []), ...(row?.scenes ?? [])]),
    available: balance(row, earned).available,
    revision: row?.revision ?? 0,
    unclaimed,
    careers,
    ride: row?.ride ?? 'pulse',
    skins: earnedSkins(coins, [
      ...(row?.ridePurchases ?? []).map((p) => p.ride),
      ...(row?.sparkRides ?? []).map((p) => p.ride),
      ...(row?.packs ?? []).flatMap((p) => p.bonus ?? []),
    ]),
    firstDraw: !row?.packs?.length && !row?.draws?.length,
    sets: row?.sets ?? [],
    equipped: row?.equipped ?? null,
  }
}

export async function getBeast(userId: string) {
  const [row, stats] = await Promise.all([readRecord(userId), petStats(userId)])
  return {
    ...beastView(userId, row, stats.earned, stats.influence, stats.coins, stats.careers, stats.unclaimed),
    mapIncome: stats.mapIncome,
  }
}

export type BeastCommand = {
  revision?: unknown
  requestId?: unknown
  count?: unknown
  expectedPrice?: unknown
  card?: unknown
  setId?: unknown
  scene?: unknown
  showOnBlog?: unknown
  ride?: unknown
}

// Charge and grant in the same document. Mint receipts never change owners,
// so retrying a request cannot reissue a set after it was sold.
export async function changeBeast(userId: string, cmd: BeastCommand, draw: boolean): Promise<BeastState> {
  const col = await collection()
  const count = cmd.count === undefined ? 1 : cmd.count
  if (count !== 1 && count !== 10) fail(400, '仅支持单抽或十连')
  const allowed = draw
    ? ['requestId', 'expectedPrice', 'count']
    : cmd.showOnBlog !== undefined
      ? ['showOnBlog']
      : cmd.ride !== undefined
        ? ['ride', 'expectedPrice']
        : cmd.scene !== undefined
          ? ['scene', 'expectedPrice']
          : cmd.setId !== undefined
            ? ['setId']
            : ['card']
  if (Object.keys(cmd).some((key) => !['revision', 'userId', ...allowed].includes(key)))
    fail(400, '请刷新后按套装操作')
  const requestId = typeof cmd.requestId === 'string' ? cmd.requestId : ''
  if (draw && !/^[a-zA-Z0-9-]{16,64}$/.test(requestId)) fail(400, '请提供有效请求编号')
  const card = cardById(cmd.scene ?? cmd.card)
  if (
    !draw &&
    cmd.showOnBlog === undefined &&
    cmd.ride === undefined &&
    cmd.setId === undefined &&
    (!card || (cmd.scene !== undefined && card.slot !== 'scene'))
  )
    fail(400, '无效外观')

  for (let i = 0; i < 8; i++) {
    const [row, { earned, influence, coins, careers, unclaimed }] = await Promise.all([
      readRecord(userId),
      petStats(userId),
    ])
    const state = beastView(userId, row, earned, influence, coins, careers, unclaimed)
    if (draw) {
      const receipt = row?.packs?.find((item) => item.requestId === requestId)
      if (receipt) {
        if (receipt.items.length !== count || receipt.price !== cmd.expectedPrice) fail(409, '请求编号已使用')
        return { ...state, batch: receipt.items, bonus: receipt.bonus }
      }
      if (row?.draws?.some((d) => d.requestId === requestId)) fail(409, '请求编号已使用')
    }
    if (cmd.revision !== state.revision) fail(409, '藏品已更新，请重新确认')
    const updatedAt = new Date().toISOString()
    const fields: Partial<PetDoc> & { updatedAt: string } = {
      beast: state.look,
      revision: state.revision + 1,
      updatedAt,
    }
    let bonus: RideId[] | undefined
    let batch: JetSet[] | undefined
    if (draw) {
      const price = drawPrice(state.firstDraw, count)
      if (cmd.expectedPrice !== price) fail(409, '抽卡价格已变化，请重新确认')
      if (state.available < price) fail(409, '可用火花不足')
      const all = (await col.distinct('packs.items.parts')) as Parts[]
      batch = drawSets(
        count,
        (n) => randomInt(n),
        await allocateIds(count),
        updatedAt,
        new Set(all.map(combinationKey)),
        state.careers,
      )
      if (!batch.length)
        fail(
          409,
          count === 10
            ? '可抽组合不足十套，未扣火花，请查看职业图鉴'
            : '当前可抽组合已售罄，未扣火花，请查看职业图鉴',
        )
      bonus = rollRides(count, state.skins, (n) => randomInt(n))
      fields.packs = [...(row?.packs ?? []), { requestId, items: batch, bonus, price, createdAt: updatedAt }]
      fields.sets = [...state.sets, ...batch]
    } else if (cmd.showOnBlog !== undefined) {
      if (typeof cmd.showOnBlog !== 'boolean') fail(400, '无效展示设置')
      fields.showOnBlog = cmd.showOnBlog
      if (!cmd.showOnBlog && !row?.beast) delete fields.beast
    } else if (cmd.ride !== undefined) {
      const ride = rideById(cmd.ride)
      if (!ride) fail(400, '未知坐骑皮肤')
      const cost = state.skins.includes(ride.id) ? 0 : ride.price
      if (cost !== cmd.expectedPrice) fail(409, '请确认火花价格')
      if (state.available < cost) fail(409, '可用火花不足')
      if (cost)
        fields.sparkRides = [...(row?.sparkRides ?? []), { ride: ride.id, price: cost, createdAt: updatedAt }]
      fields.ride = ride.id
      if (!row?.beast) delete fields.beast
    } else if (cmd.setId !== undefined) {
      if (cmd.setId === null) {
        fields.beast = { ...STARTER, scene: state.look.scene }
        fields.equipped = null
      } else {
        const item = state.sets.find((item) => item.id === cmd.setId)
        if (!item) fail(403, '尚未拥有这套藏品')
        if (item.listing) fail(409, '请先撤下挂单再装备')
        fields.equipped = item.id
        fields.beast = setLook(item, state.look.scene)
      }
    } else if (card) {
      if (cmd.scene !== undefined) {
        const price = SCENE_PRICES[card.tier]
        if (state.owned.includes(card.id)) fail(409, '背景已解锁')
        if (price !== cmd.expectedPrice || state.available < price) fail(409, '火花不足或背景价格已变化')
        fields.scenes = [
          ...(row?.scenes ?? []),
          { single: true, requestId: card.id, card: card.id, price, createdAt: updatedAt },
        ]
      } else if (!state.owned.includes(card.id)) fail(403, '尚未获得这张卡')
      if (state.equipped && card.slot !== 'scene') fail(409, '固定套装不可拆分，请先换回初始装扮')
      fields.beast = wear(state.look, card)
    }
    if (row) {
      try {
        const saved = await col.updateOne(
          {
            _id: row._id,
            revision: row.revision ?? { $exists: false },
          },
          { $set: fields },
        )
        if (!saved.matchedCount) continue
      } catch (error) {
        // Another account minted a selected look after the snapshot.
        if (draw && (error as { code?: number }).code === 11000) continue
        throw error
      }
    } else {
      try {
        await col.insertOne({ userId, ...fields })
      } catch (error) {
        if ((error as { code?: number }).code === 11000) continue
        throw error
      }
    }
    return {
      ...beastView(userId, { ...row, userId, ...fields }, earned, influence, coins, careers, unclaimed),
      batch,
      bonus,
    }
  }
  fail(409, '藏品更新中，请稍后再试')
}
