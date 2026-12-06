import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { listPeerIds } from '@server/network/repository'
import { findUserById } from '@server/auth/store'
import { getUserCard, getUserCardsByIds } from '@server/profile/cardRepository'

export type DmMessage = {
  id: string
  userLow: string
  userHigh: string
  senderId: string
  body: string
  createdAt: string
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
}

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data')
const MESSAGES_FILE = path.join(DATA_DIR, 'dm_messages.json')
const READS_FILE = path.join(DATA_DIR, 'dm_reads.json')

function pairKey(a: string, b: string): { userLow: string; userHigh: string } {
  return a < b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a }
}

function defaultAvatar(userId: string, displayName: string): string {
  const seed = encodeURIComponent(`${userId}-${displayName}`)
  return `https://api.dicebear.com/7.x/notionists/svg?seed=${seed}&backgroundColor=f4f4f5`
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

export async function usersCanDm(userId: string, peerId: string): Promise<boolean> {
  if (!userId || !peerId || userId === peerId) return false
  const peers = await listPeerIds(userId)
  return peers.includes(peerId)
}

async function resolvePeerSummary(peerId: string): Promise<DmPeerSummary> {
  const [card, user] = await Promise.all([getUserCard(peerId), findUserById(peerId)])
  const name = (card?.displayName || user?.displayName || '用户').trim() || '用户'
  return {
    peerId,
    name,
    role: card?.role?.trim() || '',
    image: card?.image?.trim() || defaultAvatar(peerId, name),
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
        image: card?.image?.trim() || defaultAvatar(id, name),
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
): Promise<DmMessage> {
  const text = body.trim().slice(0, 2000)
  if (!text) throw new Error('消息不能为空')
  if (!(await usersCanDm(senderId, peerId))) throw new Error('只能与直接好友私信')

  const { userLow, userHigh } = pairKey(senderId, peerId)
  const row: DmMessage = {
    id: randomUUID(),
    userLow,
    userHigh,
    senderId,
    body: text,
    createdAt: new Date().toISOString(),
  }
  return appendMessage(row)
}

export async function listThreadMessages(
  userId: string,
  peerId: string,
  limit = 80,
): Promise<DmMessage[]> {
  if (!(await usersCanDm(userId, peerId))) return []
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

export async function listInboxThreads(userId: string): Promise<DmThread[]> {
  const peerIds = await listPeerIds(userId)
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
      image: defaultAvatar(peerId, '用户'),
    }
    const last = byPeer.get(peerId)
    return {
      ...summary,
      lastBody: last?.lastBody ?? '',
      lastAt: last?.lastAt ?? null,
      unreadCount: last?.unread ?? 0,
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

export async function getPeerSummary(userId: string, peerId: string): Promise<DmPeerSummary | null> {
  if (!(await usersCanDm(userId, peerId))) return null
  return resolvePeerSummary(peerId)
}