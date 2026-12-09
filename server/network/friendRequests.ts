import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { fail } from '@server/http'
import { resolvePeople, resolvePersonById } from '@server/network/people'
import { connectUsers, listPeerIds } from '@server/network/repository'
import { isBlockedEitherWay } from '@server/social/blocks'
import { notify } from '@server/social/notifications'
import { applyWalletDelta, appendPurchaseLedger, ESCROW_WALLET_ID, PLATFORM_WALLET_ID } from '@server/ecoin/wallet'
import { followUser } from '@server/social/follows'
import { DAY, rateLimit } from '@server/rateLimit'

export type FriendRequestType = 'free' | 'paid'
export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected' | 'expired' | 'withdrawn'

export type FriendRequestDoc = {
  id: string
  fromId: string
  toId: string
  type: FriendRequestType
  amount?: number
  note?: string
  status: FriendRequestStatus
  createdAt: string
  expiresAt: string
  respondedAt?: string
  escrowed?: boolean
}

async function col() {
  const db = await getDb()
  return db.collection<FriendRequestDoc>('friend_requests')
}

/** 付费直连价格：12% 人脉价值，最低 88 EHC */
export async function paidConnectPrice(targetId: string): Promise<number> {
  const person = await resolvePersonById(targetId)
  const value = person?.value?.totalValue ?? 0
  return Math.max(88, Math.round(value * 0.12))
}

export async function sendFriendRequest(
  fromId: string,
  toId: string,
  type: FriendRequestType,
  noteRaw?: string,
): Promise<FriendRequestDoc> {
  if (!mongoEnabled()) fail(503, '未启用数据库')
  if (fromId === toId) fail(400, '不能加自己为好友')
  if (await isBlockedEitherWay(fromId, toId)) fail(403, '当前无法添加对方')
  if ((await listPeerIds(fromId)).includes(toId)) fail(409, '你们已经是好友')
  if (!(await rateLimit(`friend-req:${fromId}`, 20, DAY))) fail(429, '今天申请太多了，明天再来')

  const rows = await col()
  const existing = await rows.findOne({
    fromId,
    toId,
    status: 'pending',
    expiresAt: { $gt: new Date().toISOString() },
  })
  if (existing) return existing
  const reverse = await rows.findOne({
    fromId: toId,
    toId: fromId,
    status: 'pending',
    expiresAt: { $gt: new Date().toISOString() },
  })
  if (reverse) fail(409, '对方已经向你发出申请，去「好友申请」里处理')

  const note = String(noteRaw ?? '').trim().slice(0, 80)
  const amount = type === 'paid' ? await paidConnectPrice(toId) : undefined
  if (amount) {
    await applyWalletDelta(fromId, -amount)
    await applyWalletDelta(ESCROW_WALLET_ID, amount)
  }
  const now = new Date()
  const doc: FriendRequestDoc = {
    id: randomUUID(),
    fromId,
    toId,
    type,
    ...(amount ? { amount } : {}),
    ...(note ? { note } : {}),
    status: 'pending',
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 7 * DAY).toISOString(),
    ...(amount ? { escrowed: true } : {}),
  }
  try {
    await rows.insertOne(doc)
  } catch (e) {
    if (amount) {
      await applyWalletDelta(ESCROW_WALLET_ID, -amount).catch(() => {})
      await applyWalletDelta(fromId, amount).catch(() => {})
    }
    throw e
  }
  void notify({
    userId: toId,
    type: 'friend_request',
    actorId: fromId,
    text: type === 'paid' && amount ? `付费直连 · ${amount} EHC` : note || '',
    ...(amount ? { amount } : {}),
    link: '/requests',
  })
  return doc
}

export type ClientFriendRequest = {
  id: string
  type: FriendRequestType
  amount: number | null
  note: string
  status: FriendRequestStatus
  createdAt: string
  person: { id: string; name: string; image: string; role: string }
  direction: 'incoming' | 'outgoing'
}

export async function listFriendRequests(userId: string): Promise<ClientFriendRequest[]> {
  if (!mongoEnabled()) return []
  const rows = await col()
  const expired = await rows
    .find({ status: 'pending', expiresAt: { $lte: new Date().toISOString() } })
    .toArray()
  for (const d of expired) {
    if (d.type === 'paid' && d.amount && d.escrowed) {
      await applyWalletDelta(ESCROW_WALLET_ID, -d.amount).catch(() => {})
      await applyWalletDelta(d.fromId, d.amount).catch(() => {})
      await rows.updateOne({ id: d.id }, { $set: { escrowed: false } })
    }
    await rows.updateOne({ id: d.id }, { $set: { status: 'expired' } })
  }
  const docs = await rows
    .find({ $or: [{ fromId: userId }, { toId: userId }], status: { $in: ['pending', 'accepted', 'rejected'] } })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray()
  const others = docs.map((d) => (d.fromId === userId ? d.toId : d.fromId))
  const people = await resolvePeople(others)
  return docs.map((d) => {
    const incoming = d.toId === userId
    const otherId = incoming ? d.fromId : d.toId
    const p = people.get(otherId)
    return {
      id: d.id,
      type: d.type,
      amount: d.amount ?? null,
      note: d.note ?? '',
      status: d.status,
      createdAt: d.createdAt,
      direction: incoming ? 'incoming' : 'outgoing',
      person: {
        id: otherId,
        name: p?.name ?? '用户',
        image: p?.image ?? '',
        role: p?.role ?? '',
      },
    }
  })
}

export async function respondFriendRequest(
  id: string,
  userId: string,
  accept: boolean,
): Promise<{ ok: true; amountCharged?: number }> {
  if (!mongoEnabled()) fail(503, '未启用数据库')
  const rows = await col()
  const doc = await rows.findOne({ id })
  if (!doc) fail(404, '申请不存在')
  if (doc.toId !== userId) fail(403, '无权处理这条申请')
  if (doc.status !== 'pending') fail(409, '这条申请已处理')
  if (doc.expiresAt <= new Date().toISOString()) {
    if (doc.escrowed && doc.amount) {
      await applyWalletDelta(ESCROW_WALLET_ID, -doc.amount).catch(() => {})
      await applyWalletDelta(doc.fromId, doc.amount).catch(() => {})
    }
    await rows.updateOne({ id }, { $set: { status: 'expired', escrowed: false } })
    fail(409, '申请已过期')
  }
  if (await isBlockedEitherWay(doc.fromId, userId)) fail(403, '当前无法与对方建立联系')

  if (!accept) {
    if (doc.type === 'paid' && doc.amount && doc.escrowed) {
      await applyWalletDelta(ESCROW_WALLET_ID, -doc.amount)
      await applyWalletDelta(doc.fromId, doc.amount)
    }
    await rows.updateOne(
      { id, status: 'pending' },
      { $set: { status: 'rejected', respondedAt: new Date().toISOString(), escrowed: false } },
    )
    return { ok: true }
  }

  let charged: number | undefined
  if (doc.type === 'paid' && doc.amount) {
    const amount = doc.amount
    const platformCut = Math.round(amount * 0.2)
    if (doc.escrowed) {
      await applyWalletDelta(ESCROW_WALLET_ID, -amount)
    } else {
      await applyWalletDelta(doc.fromId, -amount)
    }
    await applyWalletDelta(userId, amount - platformCut)
    await applyWalletDelta(PLATFORM_WALLET_ID, platformCut)
    await appendPurchaseLedger([
      { purchaseId: doc.id, userId: doc.fromId, amount: -amount, role: 'buyer' },
      { purchaseId: doc.id, userId, amount: amount - platformCut, role: 'target' },
      { purchaseId: doc.id, userId: PLATFORM_WALLET_ID, amount: platformCut, role: 'platform' },
    ])
    charged = amount
    void notify({
      userId: doc.fromId,
      type: 'friend_accepted',
      actorId: userId,
      text: `付费直连已确认 · ${amount} EHC`,
      amount: -amount,
      link: `/u/${userId}`,
    })
  } else {
    void notify({ userId: doc.fromId, type: 'friend_accepted', actorId: userId, text: '通过了你的好友申请', link: `/u/${userId}` })
  }

  await connectUsers(doc.fromId, userId)
  await Promise.all([
    followUser(doc.fromId, userId).catch(() => {}),
    followUser(userId, doc.fromId).catch(() => {}),
  ])
  await rows.updateOne(
    { id, status: 'pending' },
    { $set: { status: 'accepted', respondedAt: new Date().toISOString(), escrowed: false } },
  )
  return { ok: true, ...(charged ? { amountCharged: charged } : {}) }
}


export async function withdrawFriendRequest(id: string, userId: string): Promise<{ ok: true }> {
  const rows = await col()
  const doc = await rows.findOne({ id })
  if (!doc) fail(404, '申请不存在')
  if (doc.fromId !== userId) fail(403, '无权撤回')
  if (doc.status !== 'pending') fail(409, '这条申请已处理')
  if (doc.type === 'paid' && doc.amount && doc.escrowed) {
    await applyWalletDelta(ESCROW_WALLET_ID, -doc.amount)
    await applyWalletDelta(doc.fromId, doc.amount)
  }
  await rows.updateOne({ id }, { $set: { status: 'withdrawn', escrowed: false, respondedAt: new Date().toISOString() } })
  return { ok: true }
}
