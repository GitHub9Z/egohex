import { defaultAvatar } from '@server/defaultAvatar'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { fail } from '@server/http'
import { listPeerIds } from '@server/network/repository'
import { findUserById } from '@server/auth/store'
import { getUserCard, getUserCardsByIds } from '@server/profile/cardRepository'
import { hiddenUserIds } from '@server/social/blocks'
import type { DmAccess } from '@/types/messages'
import { authorizeDmSend, dmAccess, listIncomingRequests, listRequestPeerIds } from './requests'

export type DmMessage = {
  id: string
  userLow: string
  userHigh: string
  senderId: string
  body: string
  createdAt: string
  /** AI 代聊生成的回复，避免双方 Agent 互相触发 */
  ai?: boolean
}

export type DmReadState = {
  userId: string
  peerId: string
  readAt: string
}

export type DmPeerSummary = {
  peerId: string
  name: string
  role: string
  image: string
  /** 仅服务端使用，勿序列化给前端 */
  isAiPersona?: boolean
}

export type DmThread = DmPeerSummary & {
  lastBody: string
  lastAt: string | null
  unreadCount: number
  access: DmAccess
}

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data')
const MESSAGES_FILE = path.join(DATA_DIR, 'dm_messages.json')
const READS_FILE = path.join(DATA_DIR, 'dm_reads.json')

function pairKey(a: string, b: string): { userLow: string; userHigh: string } {
  return a < b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a }
}

function avatarForUser(userId: string, displayName: string): string {
  return defaultAvatar(`${userId}-${displayName}`)
}

async function readJsonFile<T>(file: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(file, 'utf8')
    return JSON.parse(raw) as T
  } catch {
    await mkdir(DATA_DIR, { recursive: true })
    await writeFile(file, JSON.stringify(fallback, null, 2), 'utf8')
    return fallback
  }
}

async function writeJsonFile<T>(file: string, data: T) {
  await mkdir(DATA_DIR, { recursive: true })
  await writeFile(file, JSON.stringify(data, null, 2), 'utf8')
}

/** 能否读取会话：好友、已接受请求、或双方之间存在待处理请求 */
async function canReadThread(userId: string, peerId: string): Promise<boolean> {
  if (!userId || !peerId || userId === peerId) return false
  if (!mongoEnabled()) return (await listPeerIds(userId)).includes(peerId)
  const access = await dmAccess(userId, peerId)
  return access === 'open' || access === 'outgoing_pending' || access === 'incoming_pending'
}

async function resolvePeerSummary(peerId: string): Promise<DmPeerSummary> {
  const [card, user] = await Promise.all([getUserCard(peerId), findUserById(peerId)])
  const name = (card?.displayName || user?.displayName || '用户').trim() || '用户'
  return {
    peerId,
    name,
    role: card?.role?.trim() || '',
    image: card?.image?.trim() || avatarForUser(peerId, name),
    isAiPersona: Boolean(card?.isAiPersona),
  }
}

async function resolvePeerSummaries(peerIds: string[]): Promise<Map<string, DmPeerSummary>> {
  const ids = [...new Set(peerIds.filter(Boolean))]
  const map = new Map<string, DmPeerSummary>()
  if (!ids.length) return map

  const cards = await getUserCardsByIds(ids)
  await Promise.all(
    ids.map(async (id) => {
      const card = cards.get(id) ?? null
      const user = await findUserById(id)
      if (!card && !user) return
      const name = (card?.displayName || user?.displayName || '用户').trim() || '用户'
      map.set(id, {
        peerId: id,
        name,
        role: card?.role?.trim() || '',
        image: card?.image?.trim() || avatarForUser(id, name),
        isAiPersona: Boolean(card?.isAiPersona),
      })
    }),
  )
  return map
}

async function readAllMessages(): Promise<DmMessage[]> {
  if (mongoEnabled()) {
    const db = await getDb()
    return db.collection<DmMessage>('dm_messages').find({}).sort({ createdAt: 1 }).toArray()
  }
  return readJsonFile<DmMessage[]>(MESSAGES_FILE, [])
}

async function appendMessage(row: DmMessage): Promise<DmMessage> {
  if (mongoEnabled()) {
    const db = await getDb()
    await db.collection<DmMessage>('dm_messages').insertOne(row)
    return row
  }
  const list = await readAllMessages()
  list.push(row)
  await writeJsonFile(MESSAGES_FILE, list)
  return row
}

async function readReadStates(userId: string): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  if (mongoEnabled()) {
    const db = await getDb()
    const rows = await db.collection<DmReadState>('dm_reads').find({ userId }).toArray()
    for (const row of rows) map.set(row.peerId, row.readAt)
    return map
  }
  const all = await readJsonFile<DmReadState[]>(READS_FILE, [])
  for (const row of all.filter((r) => r.userId === userId)) map.set(row.peerId, row.readAt)
  return map
}

export async function markThreadRead(userId: string, peerId: string): Promise<void> {
  const readAt = new Date().toISOString()
  if (mongoEnabled()) {
    const db = await getDb()
    await db.collection<DmReadState>('dm_reads').updateOne(
      { userId, peerId },
      { $set: { userId, peerId, readAt } },
      { upsert: true },
    )
    return
  }
  const all = await readJsonFile<DmReadState[]>(READS_FILE, [])
  const idx = all.findIndex((r) => r.userId === userId && r.peerId === peerId)
  const row = { userId, peerId, readAt }
  if (idx >= 0) all[idx] = row
  else all.push(row)
  await writeJsonFile(READS_FILE, all)
}

function messagesForPair(messages: DmMessage[], userLow: string, userHigh: string): DmMessage[] {
  return messages.filter((m) => m.userLow === userLow && m.userHigh === userHigh)
}

export async function insertDirectMessage(row: DmMessage): Promise<DmMessage> {
  return appendMessage(row)
}

export async function sendDirectMessage(
  senderId: string,
  peerId: string,
  body: string,
): Promise<{ message: DmMessage; isNewRequest: boolean }> {
  const text = body.trim().slice(0, 2000)
  if (!text) fail(400, '消息不能为空')
  if (!senderId || !peerId || senderId === peerId) fail(400, '不能给自己发消息')

  let isNewRequest = false
  if (mongoEnabled()) {
    isNewRequest = await authorizeDmSend(senderId, peerId, text)
  } else if (!(await listPeerIds(senderId)).includes(peerId)) {
    fail(403, '只能与直接好友私信')
  }

  const { userLow, userHigh } = pairKey(senderId, peerId)
  const row: DmMessage = {
    id: randomUUID(),
    userLow,
    userHigh,
    senderId,
    body: text,
    createdAt: new Date().toISOString(),
  }
  return { message: await appendMessage(row), isNewRequest }
}

export async function listThreadMessages(
  userId: string,
  peerId: string,
  limit = 80,
): Promise<DmMessage[]> {
  if (!(await canReadThread(userId, peerId))) return []
  const { userLow, userHigh } = pairKey(userId, peerId)
  const cap = Math.min(Math.max(limit, 1), 200)

  if (mongoEnabled()) {
    const db = await getDb()
    const rows = await db
      .collection<DmMessage>('dm_messages')
      .find({ userLow, userHigh })
      .sort({ createdAt: -1 })
      .limit(cap)
      .toArray()
    return rows.reverse()
  }

  const all = await readAllMessages()
  const thread = messagesForPair(all, userLow, userHigh)
  return thread.slice(-cap)
}

/** 账号切换列表用：直接统计所有私信未读，不依赖好友/请求过滤 */
export async function unreadDmCount(userId: string): Promise<number> {
  if (!mongoEnabled()) return 0
  try {
    const db = await getDb()
    const [messages, reads] = await Promise.all([
      db
        .collection<DmMessage>('dm_messages')
        .find({ $or: [{ userLow: userId }, { userHigh: userId }], senderId: { $ne: userId } })
        .toArray(),
      db.collection<DmReadState>('dm_reads').find({ userId }).toArray(),
    ])
    const readAt = new Map(reads.map((r) => [r.peerId, r.readAt]))
    return messages.reduce((count, message) => {
      const peerId = message.userLow === userId ? message.userHigh : message.userLow
      const seen = readAt.get(peerId)
      return count + (!seen || message.createdAt > seen ? 1 : 0)
    }, 0)
  } catch (e) {
    console.warn('[accounts] unread count failed', e)
    return 0
  }
}

export async function listInboxThreads(userId: string): Promise<DmThread[]> {
  const friendIds = await listPeerIds(userId)
  const { open: acceptedIds, outgoing: outgoingIds } = await listRequestPeerIds(userId)
  const hidden = await hiddenUserIds(userId)
  const outgoingSet = new Set(outgoingIds)
  const peerIds = [...new Set([...friendIds, ...acceptedIds, ...outgoingIds])].filter((id) => !hidden.has(id))
  if (!peerIds.length) return []

  const reads = await readReadStates(userId)
  const summaries = await resolvePeerSummaries(peerIds)

  const byPeer = new Map<string, { lastBody: string; lastAt: string; unread: number }>()

  const allRelevant = mongoEnabled()
    ? await (async () => {
        const db = await getDb()
        return db
          .collection<DmMessage>('dm_messages')
          .find({ $or: [{ userLow: userId }, { userHigh: userId }] })
          .sort({ createdAt: 1 })
          .toArray()
      })()
    : (await readAllMessages()).filter((m) => m.userLow === userId || m.userHigh === userId)

  for (const peerId of peerIds) {
    const readAt = reads.get(peerId) ?? ''
    const peerMsgs = allRelevant.filter((m) => {
      const peer = m.userLow === userId ? m.userHigh : m.userLow
      return peer === peerId
    })
    if (!peerMsgs.length) continue
    const last = peerMsgs[peerMsgs.length - 1]!
    const unread = peerMsgs.filter(
      (m) => m.senderId !== userId && (!readAt || m.createdAt > readAt),
    ).length
    byPeer.set(peerId, { lastBody: last.body, lastAt: last.createdAt, unread })
  }

  const threads: DmThread[] = peerIds.map((peerId) => {
    const summary = summaries.get(peerId) ?? {
      peerId,
      name: '用户',
      role: '',
      image: avatarForUser(peerId, '用户'),
    }
    const last = byPeer.get(peerId)
    return {
      ...summary,
      lastBody: last?.lastBody ?? '',
      lastAt: last?.lastAt ?? null,
      unreadCount: last?.unread ?? 0,
      access: (outgoingSet.has(peerId) ? 'outgoing_pending' : 'open') as DmAccess,
    }
  })

  threads.sort((a, b) => {
    const ta = a.lastAt ?? ''
    const tb = b.lastAt ?? ''
    if (ta !== tb) return tb.localeCompare(ta)
    return a.name.localeCompare(b.name, 'zh')
  })

  return threads
}

/** 打开会话时用：返回对方资料和当前私信权限；对方不存在时返回 null */
export async function getThreadPeer(
  userId: string,
  peerId: string,
): Promise<{ peer: DmPeerSummary; access: DmAccess } | null> {
  if (!peerId || userId === peerId) return null
  if (!(await findUserById(peerId))) return null
  const access: DmAccess = mongoEnabled()
    ? await dmAccess(userId, peerId)
    : (await listPeerIds(userId)).includes(peerId)
      ? 'open'
      : 'none'
  return { peer: await resolvePeerSummary(peerId), access }
}

export async function listIncomingRequestThreads(userId: string) {
  const rows = await listIncomingRequests(userId)
  const hidden = await hiddenUserIds(userId)
  const visible = rows.filter((r) => !hidden.has(r.fromId))
  const summaries = await resolvePeerSummaries(visible.map((r) => r.fromId))
  return visible
    .map((r) => {
      const s = summaries.get(r.fromId)
      if (!s) return null
      const { isAiPersona: _omit, ...peer } = s
      return { ...peer, body: r.firstBody, createdAt: r.updatedAt }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
}