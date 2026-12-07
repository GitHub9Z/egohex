import { getDb, mongoEnabled } from '@server/db/mongo'
import { fail } from '@server/http'
import { isAiPersonaUser } from '@server/auth/store'
import { DAY, rateLimit } from '@server/rateLimit'
import { blockState } from '@server/social/blocks'
import { notify } from '@server/social/notifications'
import type { DmAccess } from '@/types/messages'

/**
 * 非直接好友的第一条消息是「消息请求」：对方接受前只能发这一条，
 * 接受后和好友一样可以正常私信。
 */
export type DmRequestDoc = {
  userLow: string
  userHigh: string
  fromId: string
  toId: string
  status: 'pending' | 'accepted' | 'ignored'
  firstBody: string
  createdAt: string
  updatedAt: string
}

function pairKey(a: string, b: string) {
  return a < b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a }
}

async function col() {
  const db = await getDb()
  return db.collection<DmRequestDoc>('dm_requests')
}

export async function areDirectFriends(a: string, b: string): Promise<boolean> {
  if (!mongoEnabled() || a === b) return false
  const db = await getDb()
  return Boolean(await db.collection('connections').findOne(pairKey(a, b)))
}

export async function getDmRequest(a: string, b: string): Promise<DmRequestDoc | null> {
  if (!mongoEnabled()) return null
  return (await col()).findOne(pairKey(a, b))
}

export async function dmAccess(viewerId: string, peerId: string): Promise<DmAccess> {
  if (!viewerId || !peerId || viewerId === peerId) return 'none'
  const blocks = await blockState(viewerId, peerId)
  if (blocks.blockedByMe || blocks.blockedMe) return 'blocked'
  if (await areDirectFriends(viewerId, peerId)) return 'open'
  const req = await getDmRequest(viewerId, peerId)
  if (!req) return 'none'
  if (req.status === 'accepted') return 'open'
  if (req.fromId === viewerId) return 'outgoing_pending'
  return req.status === 'pending' ? 'incoming_pending' : 'none'
}

/** 发消息前调用：返回 true 表示这是一条新的消息请求（需要通知对方） */
export async function authorizeDmSend(senderId: string, peerId: string, body: string): Promise<boolean> {
  const access = await dmAccess(senderId, peerId)
  if (access === 'open') return false
  if (access === 'blocked') fail(403, '当前无法给对方发消息')
  if (access === 'outgoing_pending') fail(403, '已发送消息请求，对方接受后才能继续发送')
  if (access === 'incoming_pending') fail(403, '请先接受对方的消息请求')

  // 平台人设不接收陌生消息，只能通过解锁建立联系
  if (await isAiPersonaUser(peerId)) fail(403, '对方暂不接收消息请求，可通过解锁建立联系')
  if (!(await rateLimit(`dmreq:${senderId}`, 20, DAY))) fail(429, '今天发出的消息请求太多了，明天再试')

  const now = new Date().toISOString()
  await (await col()).updateOne(
    pairKey(senderId, peerId),
    {
      $set: {
        fromId: senderId,
        toId: peerId,
        status: 'pending',
        firstBody: body.slice(0, 280),
        updatedAt: now,
        createdAt: now,
      },
      $setOnInsert: pairKey(senderId, peerId),
    },
    { upsert: true },
  )
  return true
}

export async function notifyDmRequest(senderId: string, peerId: string, body: string) {
  void notify({
    userId: peerId,
    type: 'dm_request',
    actorId: senderId,
    text: body.slice(0, 80),
    link: `/?hub=messages&peer=${encodeURIComponent(senderId)}`,
  })
}

export async function respondDmRequest(
  userId: string,
  peerId: string,
  action: 'accept' | 'ignore',
): Promise<void> {
  const req = await getDmRequest(userId, peerId)
  if (!req || req.toId !== userId || req.status !== 'pending') fail(404, '没有待处理的消息请求')
  await (await col()).updateOne(pairKey(userId, peerId), {
    $set: { status: action === 'accept' ? 'accepted' : 'ignored', updatedAt: new Date().toISOString() },
  })
  if (action === 'accept') {
    void notify({
      userId: peerId,
      type: 'dm_request_accepted',
      actorId: userId,
      link: `/?hub=messages&peer=${encodeURIComponent(userId)}`,
    })
  }
}

/** 删除好友时一并收回「已接受的消息请求」，否则删了好友还能继续私信 */
export async function clearDmRequest(a: string, b: string): Promise<void> {
  if (!mongoEnabled()) return
  await (await col()).deleteOne(pairKey(a, b))
}

export async function listIncomingRequests(userId: string): Promise<DmRequestDoc[]> {
  if (!mongoEnabled()) return []
  return (await col()).find({ toId: userId, status: 'pending' }).sort({ updatedAt: -1 }).limit(50).toArray()
}

/** 私信列表里除了好友，还要包含已接受的请求和我发出、等待对方处理的请求 */
export async function listRequestPeerIds(userId: string): Promise<{ open: string[]; outgoing: string[] }> {
  if (!mongoEnabled()) return { open: [], outgoing: [] }
  const rows = await (await col())
    .find({ $or: [{ userLow: userId }, { userHigh: userId }], status: { $in: ['accepted', 'pending'] } })
    .toArray()
  const open: string[] = []
  const outgoing: string[] = []
  for (const r of rows) {
    const peer = r.userLow === userId ? r.userHigh : r.userLow
    if (r.status === 'accepted') open.push(peer)
    else if (r.fromId === userId) outgoing.push(peer)
  }
  return { open, outgoing }
}
