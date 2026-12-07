import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type ConnectionRecord = {
  /** 较小的 userId，保证无向边唯一 */
  userLow: string
  /** 较大的 userId */
  userHigh: string
  createdAt: string
  viaInviteToken?: string
}

const DATA_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/connections.json')

function pairKey(a: string, b: string): { userLow: string; userHigh: string } {
  return a < b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a }
}

async function readFileConnections(): Promise<ConnectionRecord[]> {
  try {
    const raw = await readFile(DATA_FILE, 'utf8')
    return JSON.parse(raw) as ConnectionRecord[]
  } catch {
    await mkdir(path.dirname(DATA_FILE), { recursive: true })
    await writeFile(DATA_FILE, '[]', 'utf8')
    return []
  }
}

async function writeFileConnections(rows: ConnectionRecord[]) {
  await writeFile(DATA_FILE, JSON.stringify(rows, null, 2), 'utf8')
}

/** 建立一度人脉（幂等） */
export async function connectUsers(
  userId: string,
  peerUserId: string,
  viaInviteToken?: string,
): Promise<ConnectionRecord | null> {
  if (!userId || !peerUserId || userId === peerUserId) return null
  const { userLow, userHigh } = pairKey(userId, peerUserId)
  const row: ConnectionRecord = {
    userLow,
    userHigh,
    createdAt: new Date().toISOString(),
    ...(viaInviteToken ? { viaInviteToken } : {}),
  }

  if (mongoEnabled()) {
    const db = await getDb()
    await db.collection<ConnectionRecord>('connections').updateOne(
      { userLow, userHigh },
      { $setOnInsert: row },
      { upsert: true },
    )
    return row
  }

  const list = await readFileConnections()
  if (list.some((r) => r.userLow === userLow && r.userHigh === userHigh)) {
    return list.find((r) => r.userLow === userLow && r.userHigh === userHigh) ?? row
  }
  list.push(row)
  await writeFileConnections(list)
  return row
}

/** 解除一度人脉（删除好友 / 屏蔽时调用），返回是否真的删掉了一条边 */
export async function disconnectUsers(userId: string, peerUserId: string): Promise<boolean> {
  if (!userId || !peerUserId || userId === peerUserId) return false
  const { userLow, userHigh } = pairKey(userId, peerUserId)

  if (mongoEnabled()) {
    const db = await getDb()
    const res = await db.collection<ConnectionRecord>('connections').deleteOne({ userLow, userHigh })
    return res.deletedCount > 0
  }

  const list = await readFileConnections()
  const next = list.filter((r) => !(r.userLow === userLow && r.userHigh === userHigh))
  if (next.length === list.length) return false
  await writeFileConnections(next)
  return true
}

/** 列出一度邻居 userId */
export async function listPeerIds(userId: string): Promise<string[]> {
  if (!userId) return []

  if (mongoEnabled()) {
    const db = await getDb()
    const rows = await db
      .collection<ConnectionRecord>('connections')
      .find({ $or: [{ userLow: userId }, { userHigh: userId }] })
      .toArray()
    return rows.map((r) => (r.userLow === userId ? r.userHigh : r.userLow))
  }

  const list = await readFileConnections()
  return list
    .filter((r) => r.userLow === userId || r.userHigh === userId)
    .map((r) => (r.userLow === userId ? r.userHigh : r.userLow))
}
