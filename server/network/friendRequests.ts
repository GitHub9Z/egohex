import { MESSAGE_COLLECTION } from '@server/db/messageStore'
import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { fail } from '@server/errors'
import { resolvePeople, resolvePersonById } from '@server/network/people'
import { connectUsers, listPeerIds } from '@server/network/repository'
import { buildAdjacency, loadAllConnections } from '@server/network/connectionGraph'
import { getUserCard } from '@server/profile/cardRepository'
import { isBlockedEitherWay } from '@server/social/blocks'
import { notify } from '@server/social/notifications'
import { applyWalletDelta, appendPurchaseLedger, ESCROW_WALLET_ID, PLATFORM_WALLET_ID } from '@server/ecoin/wallet'
import { followUser } from '@server/social/follows'
import { DAY, rateLimit } from '@server/rateLimit'

export type FriendRequestType = 'free' | 'paid'
export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected' | 'expired' | 'withdrawn'

export type FriendRequestDoc = {
  kind: 'friend_request'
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
  /** 非公开账号：先由人脉链路逐级引荐，最后才到 target */
  finalToId?: string
  referralPath?: string[]
  approvedBy?: string[]
}

async function shortestPath(fromId: string, toId: string): Promise<string[] | null> {
  const adj = buildAdjacency(await loadAllConnections())
  const prev = new Map<string, string>()
  const seen = new Set([fromId])
  let queue = [fromId]
  while (queue.length) {
    const next: string[] = []
    for (const id of queue) {
      for (const edge of adj.get(id) ?? []) {
        if (seen.has(edge.peer)) continue
        seen.add(edge.peer)
        prev.set(edge.peer, id)
        if (edge.peer === toId) {
          const path = [toId]
          let cur = toId
          while (cur !== fromId) {
            cur = prev.get(cur)!
            path.unshift(cur)
          }
          return path
        }
        next.push(edge.peer)
      }
    }
    queue = next
  }
  return null
}

async function col() {
  const db = await getDb()
  return db.collection<FriendRequestDoc>(MESSAGE_COLLECTION)
}

/** 我发给 targetId 且仍在处理中的申请；引荐中的申请 toId 是中间人，目标在 finalToId */
function pendingToTarget(fromId: string, targetId: string) {
  return {
    kind: 'friend_request' as const,
    fromId,
    status: 'pending' as const,
    expiresAt: { $gt: new Date().toISOString() },
    $or: [{ toId: targetId }, { finalToId: targetId }],
  }
}

export async function hasPendingFriendRequest(fromId: string, targetId: string): Promise<boolean> {
  if (!mongoEnabled()) return false
  return Boolean(await (await col()).findOne(pendingToTarget(fromId, targetId), { projection: { _id: 1 } }))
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
  const existing = await rows.findOne(pendingToTarget(fromId, toId))
  if (existing) return existing
  const reverse = await rows.findOne({
    kind: 'friend_request',
    fromId: toId,
    toId: fromId,
    status: 'pending',
    expiresAt: { $gt: new Date().toISOString() },
  })
  if (reverse) fail(409, '对方已经向你发出申请，去「好友申请」里处理')

  const note = String(noteRaw ?? '').trim().slice(0, 80)
  const targetCard = await getUserCard(toId)
  const isPublic = Boolean(targetCard?.isPublicAccount)
  let referralPath: string[] | undefined
  let deliverTo = toId
  if (!isPublic) {
    const path = await shortestPath(fromId, toId)
    if (!path) fail(403, '你们之间暂无人脉链路，无法发起引荐')
    if (path.length < 3) fail(403, '需要先建立好友关系才能申请')
    referralPath = path
    deliverTo = path[1]!
  }
  const amount = type === 'paid' ? await paidConnectPrice(toId) : undefined
  if (amount) {
    await applyWalletDelta(fromId, -amount)
    await applyWalletDelta(ESCROW_WALLET_ID, amount)
  }
  const now = new Date()
  const doc: FriendRequestDoc = {
    kind: 'friend_request',
    id: randomUUID(),
    fromId,
    toId: deliverTo,
    ...(referralPath ? { finalToId: toId, referralPath, approvedBy: [] } : {}),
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
    userId: deliverTo,
    type: 'friend_request',
    actorId: fromId,
    text: referralPath ? '人脉引荐申请，请确认是否继续传递' : type === 'paid' && amount ? `付费直连 · ${amount} EHC` : note || '',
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
  /** 该申请还在人脉链路上逐级确认 */
  referral?: boolean
  referralPath?: { id: string; name: string; image: string }[]
  referralApprovedIds?: string[]
  referralWaitingId?: string
}

function pendingFor(userId: string) {
  return { kind: 'friend_request', toId: userId, status: 'pending', expiresAt: { $gt: new Date().toISOString() } } as const
}

export async function pendingFriendCount(userId: string) {
  if (!mongoEnabled()) return 0
  return (await col()).countDocuments(pendingFor(userId))
}

// Inbox polling must never trigger expiry settlement or load a referral graph.
export async function latestPendingFriend(userId: string) {
  if (!mongoEnabled()) return null
  const request = await (await col()).findOne(pendingFor(userId), { sort: { createdAt: -1 } })
  if (!request) return null
  const card = await getUserCard(request.fromId)
  return {
    name: card?.displayName?.trim() || '用户',
    note: request.note || '',
    referral: Boolean(request.referralPath?.length),
    createdAt: request.createdAt,
  }
}

export async function listFriendRequests(userId: string): Promise<ClientFriendRequest[]> {
  if (!mongoEnabled()) return []
  const rows = await col()
  const expired = await rows
    .find({ kind: 'friend_request', status: 'pending', expiresAt: { $lte: new Date().toISOString() } })
    .toArray()
  for (const d of expired) {
    if (d.type === 'paid' && d.amount && d.escrowed) {
      await applyWalletDelta(ESCROW_WALLET_ID, -d.amount).catch(() => {})
      await applyWalletDelta(d.fromId, d.amount).catch(() => {})
      await rows.updateOne({ kind: 'friend_request', id: d.id }, { $set: { escrowed: false } })
    }
    await rows.updateOne({ kind: 'friend_request', id: d.id }, { $set: { status: 'expired' } })
  }
  // Don't bury pending requests under the history limit.
  const scope = { kind: 'friend_request' as const, $or: [{ fromId: userId }, { toId: userId }] }
  const [pending, history] = await Promise.all([
    rows.find({ ...scope, status: 'pending' }).sort({ createdAt: -1 }).toArray(),
    rows.find({ ...scope, status: { $in: ['accepted', 'rejected'] } }).sort({ createdAt: -1 }).limit(50).toArray(),
  ])
  const docs = [...pending, ...history]
  const others = docs.map((d) =>
    d.fromId === userId ? (d.finalToId ?? d.toId) : d.fromId,
  )
  const pathIds = docs.flatMap((d) => d.referralPath ?? [])
  const people = await resolvePeople([...new Set([...others, ...pathIds])])
  return docs.map((d) => {
    const incoming = d.toId === userId
    const otherId = incoming ? d.fromId : (d.finalToId ?? d.toId)
    const p = people.get(otherId)
    return {
      id: d.id,
      type: d.type,
      amount: d.amount ?? null,
      note: d.note ?? '',
      status: d.status,
      createdAt: d.createdAt,
      direction: incoming ? 'incoming' : 'outgoing',
      ...(d.referralPath?.length
        ? {
            referral: true,
            referralPath: d.referralPath.map((id) => ({
              id,
              name: people.get(id)?.name ?? '用户',
              image: people.get(id)?.image ?? '',
            })),
            referralApprovedIds: d.approvedBy ?? [],
            referralWaitingId: d.toId,
          }
        : {}),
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
  const doc = await rows.findOne({ kind: 'friend_request', id })
  if (!doc) fail(404, '申请不存在')
  if (doc.toId !== userId) fail(403, '无权处理这条申请')
  if (doc.status !== 'pending') fail(409, '这条申请已处理')
  if (doc.expiresAt <= new Date().toISOString()) {
    if (doc.escrowed && doc.amount) {
      await applyWalletDelta(ESCROW_WALLET_ID, -doc.amount).catch(() => {})
      await applyWalletDelta(doc.fromId, doc.amount).catch(() => {})
    }
    await rows.updateOne({ kind: 'friend_request', id }, { $set: { status: 'expired', escrowed: false } })
    fail(409, '申请已过期')
  }
  if (await isBlockedEitherWay(doc.fromId, userId)) fail(403, '当前无法与对方建立联系')

  if (!accept) {
    if (doc.type === 'paid' && doc.amount && doc.escrowed) {
      await applyWalletDelta(ESCROW_WALLET_ID, -doc.amount)
      await applyWalletDelta(doc.fromId, doc.amount)
    }
    await rows.updateOne(
      { kind: 'friend_request', id, toId: userId, status: 'pending' },
      { $set: { status: 'rejected', respondedAt: new Date().toISOString(), escrowed: false } },
    )
    return { ok: true }
  }

  // 非公开账号：申请沿人脉链路逐级传递，中间人通过后继续往前，不建立好友关系
  if (doc.referralPath?.length && doc.finalToId && userId !== doc.finalToId) {
    const path = doc.referralPath
    const idx = path.indexOf(userId)
    const next = path[idx + 1]
    const approvedBy = [...new Set([...(doc.approvedBy ?? []), userId])]
    if (!next) fail(409, '引荐链路异常')
    if (next === doc.finalToId) {
      await rows.updateOne(
        { kind: 'friend_request', id, toId: userId, status: 'pending' },
        { $set: { toId: next, approvedBy, respondedAt: new Date().toISOString() } },
      )
      void notify({
        userId: next,
        type: 'friend_request',
        actorId: doc.fromId,
        text: '经人脉链路引荐的好友申请',
        link: '/requests',
      })
      return { ok: true }
    }
    await rows.updateOne(
      { kind: 'friend_request', id, toId: userId, status: 'pending' },
      { $set: { toId: next, approvedBy, respondedAt: new Date().toISOString() } },
    )
    void notify({
      userId: next,
      type: 'friend_request',
      actorId: doc.fromId,
      text: '人脉引荐申请，请确认是否继续传递',
      link: '/requests',
    })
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
    // Mutual follows are automatic. Only send the acceptance notice.
    followUser(doc.fromId, userId, { silent: true }).catch(() => {}),
    followUser(userId, doc.fromId, { silent: true }).catch(() => {}),
  ])
  await rows.updateOne(
    { kind: 'friend_request', id, toId: userId, status: 'pending' },
    { $set: { status: 'accepted', respondedAt: new Date().toISOString(), escrowed: false } },
  )
  return { ok: true, ...(charged ? { amountCharged: charged } : {}) }
}


export async function withdrawFriendRequest(id: string, userId: string): Promise<{ ok: true }> {
  const rows = await col()
  const doc = await rows.findOne({ kind: 'friend_request', id })
  if (!doc) fail(404, '申请不存在')
  if (doc.fromId !== userId) fail(403, '无权撤回')
  if (doc.status !== 'pending') fail(409, '这条申请已处理')
  if (doc.type === 'paid' && doc.amount && doc.escrowed) {
    await applyWalletDelta(ESCROW_WALLET_ID, -doc.amount)
    await applyWalletDelta(doc.fromId, doc.amount)
  }
  await rows.updateOne({ kind: 'friend_request', id }, { $set: { status: 'withdrawn', escrowed: false, respondedAt: new Date().toISOString() } })
  return { ok: true }
}
