import { randomUUID } from 'node:crypto'
import { fail } from '@server/errors'
import { RARITIES, STARTER } from '@/lib/starBeast'
import { MAX_PRICE, PAGE_SIZE, type MarketAction, type MarketPage, type Trade } from '@/lib/jetSets'
import { collection, readRecord, settle } from './records'
import { getBeast } from './store'

const serial = (value: unknown) => typeof value === 'string' && /^\d{7,16}$/.test(value)
export async function marketPage(userId: string, page: number, tier: string): Promise<MarketPage> {
  if (!Number.isSafeInteger(page) || page < 0 || page > 1000000 || (tier && !RARITIES.some((t) => tier === t)))
    fail(400, '无效筛选条件')
  const col = await collection()
  const result = await col
    .aggregate<{ items: MarketPage['items']; count: { total: number }[] }>([
      { $match: { 'sets.listing.id': { $exists: true } } },
      { $project: { sets: 1, userId: 1 } },
      { $unwind: '$sets' },
      { $match: { 'sets.listing.id': { $exists: true }, ...(tier ? { 'sets.tier': tier } : {}) } },
      {
        $facet: {
          items: [
            { $sort: { 'sets.listing.createdAt': -1, 'sets.id': -1 } },
            { $skip: page * PAGE_SIZE },
            { $limit: PAGE_SIZE },
            { $replaceWith: { $mergeObjects: ['$sets', { mine: { $eq: ['$userId', { $literal: userId }] } }] } },
          ],
          count: [{ $count: 'total' }],
        },
      },
    ])
    .next()
  return { items: result?.items ?? [], total: result?.count[0]?.total ?? 0 }
}

export async function tradeHistory(setId: string) {
  if (!serial(setId)) fail(400, '无效藏品编号')
  return (await collection())
    .aggregate<Trade>([
      { $match: { 'sales.setId': setId } },
      { $project: { sales: 1 } },
      { $unwind: '$sales' },
      { $match: { 'sales.setId': setId } },
      { $sort: { 'sales.item.transfers': -1 } },
      { $limit: 10 },
      {
        $project: { _id: 0, price: '$sales.price', createdAt: '$sales.createdAt', transfer: '$sales.item.transfers' },
      },
    ])
    .toArray()
}

async function purchase(userId: string, cmd: MarketAction, revision: number) {
  const { setId, listingId, expectedPrice: price } = cmd
  if (!listingId) fail(400, '缺少挂单编号')
  const col = await collection()
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await readRecord(userId)
    const paid = row?.purchases?.find((p) => p.listingId === listingId)
    if (paid) {
      if (paid.setId !== setId || paid.price !== price) fail(409, '订单与报价不一致')
      return
    }
    const offer = { id: setId, 'listing.id': listingId, 'listing.price': price }
    const seller = await col.findOne({ sets: { $elemMatch: offer } }, { projection: { userId: 1 } })
    if (!seller) {
      // The same buyer may just have settled a duplicate submission.
      if (attempt === 0) continue
      fail(409, '挂单已失效，请刷新市场')
    }
    if (seller.userId === userId) fail(403, '不能购买自己的挂单')
    const state = await getBeast(userId)
    if (state.revision !== (row?.revision ?? 0)) continue
    if (revision !== state.revision) fail(409, '余额已变化，请重新确认')
    if (state.available < price) fail(409, '可用火花不足')
    const pending = { listingId, seller: seller.userId, setId, price }
    const updatedAt = new Date().toISOString()
    if (row) {
      const saved = await col.updateOne(
        { _id: row._id, revision: row.revision ?? { $exists: false }, pending: { $exists: false } },
        { $set: { pending, updatedAt }, $inc: { revision: 1 } },
      )
      if (!saved.matchedCount) continue
    } else {
      try {
        await col.insertOne({ userId, pending, revision: 1, updatedAt })
      } catch (error) {
        if ((error as { code?: number }).code === 11000) continue
        throw error
      }
    }
    await settle(userId, pending)
    if (!(await col.findOne({ userId, 'purchases.listingId': listingId }, { projection: { _id: 1 } })))
      fail(409, '挂单已售出或撤下，未扣火花')
    return
  }
  fail(409, '交易状态已变化，请重新确认')
}

export async function changeMarket(userId: string, cmd: MarketAction & { revision: number; userId?: string }) {
  const { setId, action, listingId, expectedPrice: price, revision } = cmd
  if (
    !serial(setId) ||
    !['list', 'cancel', 'buy'].includes(action) ||
    !Number.isSafeInteger(revision) ||
    !Number.isSafeInteger(price) ||
    price < 1 ||
    price > MAX_PRICE ||
    (action === 'list'
      ? listingId !== undefined
      : typeof listingId !== 'string' || !/^[0-9a-f-]{36}$/.test(listingId)) ||
    Object.keys(cmd).some(
      (key) => !['userId', 'action', 'listingId', 'expectedPrice', 'revision', 'setId'].includes(key),
    )
  )
    fail(400, '请确认藏品和火花价格')
  if (action === 'buy') {
    await purchase(userId, cmd, revision)
  } else {
    const row = await readRecord(userId)
    const item = row?.sets?.find((i) => i.id === setId)
    if (!row || !item) fail(403, '只能操作自己拥有的藏品')
    if (
      (row.revision ?? 0) !== revision ||
      (action === 'list' ? !!item.listing : item.listing?.id !== listingId || item.listing?.price !== price)
    )
      fail(409, '挂单已变更')
    const updatedAt = new Date().toISOString()
    if (action === 'list') item.listing = { id: randomUUID(), price, createdAt: updatedAt }
    else delete item.listing
    // Listings are locked. Switch back to the starter in the same write so
    // neither the blog nor the game can continue wearing a sold set.
    const clear =
      row.equipped === setId
        ? { equipped: null, beast: { ...STARTER, scene: row.beast?.scene ?? STARTER.scene } }
        : {}
    const result = await (
      await collection()
    ).updateOne(
      { _id: row._id, revision: row.revision ?? { $exists: false } },
      { $set: { sets: row.sets, updatedAt, ...clear }, $inc: { revision: 1 } },
    )
    if (!result.matchedCount) fail(409, '挂单已变更，请刷新')
  }
  return getBeast(userId)
}
