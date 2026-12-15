import { defaultAvatar } from '@server/defaultAvatar'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MESSAGE_COLLECTION, pairKey, readDirectSummaries, type DirectSummary } from '@server/db/messageStore'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { fail } from '@server/errors'
import { listPeerIds } from '@server/network/repository'
import { findUserById } from '@server/auth/store'
import { getUserCard, getUserCardsByIds } from '@server/profile/cardRepository'
import { hiddenUserIds } from '@server/social/blocks'
import type { DmAccess } from '@/types/messages'
import { authorizeDmSend, dmAccess, listIncomingRequests, listRequestPeerIds } from './requests'

export type DmMessage = {
  kind: 'direct'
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
      const user = card?.displayName ? null : await findUserById(id)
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
    return db.collection<DmMessage>(MESSAGE_COLLECTION).find({ kind: 'direct' }).sort({ createdAt: 1 }).toArray()
  }
  return readJsonFile<DmMessage[]>(MESSAGES_FILE, [])
}

async function appendMessage(row: DmMessage): Promise<DmMessage> {
  if (mongoEnabled()) {
    const db = await getDb()
    await db.collection<DmMessage>(MESSAGE_COLLECTION).insertOne(row)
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
    kind: 'direct',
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
      .collection<DmMessage>(MESSAGE_COLLECTION)
      .find({ kind: 'direct', userLow, userHigh })
      .sort({ createdAt: -1 })
      .limit(cap)
      .toArray()
    return rows.reverse()
  }

  const all = await readAllMessages()
  const thread = messagesForPair(all, userLow, userHigh)
  return thread.slice(-cap)
}

// The list, navigation badge and account switcher must agree about visibility.
// A pending DM counts once until handled, even after opening its first message.
async function readDirectInbox(userId: string, countOnly = false) {
  const [friends, requests, hidden, reads] = await Promise.all([
    listPeerIds(userId), listRequestPeerIds(userId), hiddenUserIds(userId), readReadStates(userId),
  ])
  const open = new Set([...friends, ...requests.open])
  const incoming = new Map(requests.incoming.filter((r) => !open.has(r.fromId)).map((r) => [r.fromId, r]))
  const peers = new Set([...open, ...requests.outgoing, ...incoming.keys()].filter((id) => !hidden.has(id)))
  const byPeer = new Map<string, DirectSummary>()
  for (const [id, request] of incoming) {
    if (peers.has(id)) byPeer.set(id, { lastBody: request.firstBody, lastAt: request.updatedAt, unread: 1 })
  }
  const conversationIds = [...peers].filter((id) => !incoming.has(id))
  if (conversationIds.length && mongoEnabled()) {
    const direct = await readDirectSummaries(await getDb(), userId, conversationIds, reads, countOnly)
    for (const [id, summary] of direct) byPeer.set(id, summary)
  } else if (conversationIds.length) {
    for (const msg of await readAllMessages()) {
      if (msg.userLow !== userId && msg.userHigh !== userId) continue
      const id = msg.userLow === userId ? msg.userHigh : msg.userLow
      if (!peers.has(id)) continue
      const last = byPeer.get(id)
      const unread = (last?.unread ?? 0) + Number(msg.senderId !== userId && msg.createdAt > (reads.get(id) ?? ''))
      byPeer.set(id, { lastBody: msg.body, lastAt: msg.createdAt, unread })
    }
  }
  return { peerIds: [...peers], byPeer, open, incoming }
}

export async function unreadDmCount(userId: string): Promise<number> {
  const { byPeer } = await readDirectInbox(userId, true)
  return [...byPeer.values()].reduce((sum, row) => sum + row.unread, 0)
}

export async function listInboxThreads(userId: string): Promise<DmThread[]> {
  const { peerIds, byPeer, open, incoming } = await readDirectInbox(userId)
  const summaries = await resolvePeerSummaries(peerIds)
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
      access: open.has(peerId) ? 'open' : incoming.has(peerId) ? 'incoming_pending' : 'outgoing_pending',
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