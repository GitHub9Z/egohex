import { getInvite } from '@server/invite/repository'
import type { ConnectionRecord } from './repository'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getDb, mongoEnabled } from '@server/db/mongo'

const DATA_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/connections.json')

export async function loadAllConnections(): Promise<ConnectionRecord[]> {
  if (mongoEnabled()) {
    const db = await getDb()
    return db.collection<ConnectionRecord>('connections').find({}).toArray()
  }
  try {
    const raw = await readFile(DATA_FILE, 'utf8')
    return JSON.parse(raw) as ConnectionRecord[]
  } catch {
    return []
  }
}

export type AdjEdge = { peer: string; createdAt: string }

export function buildAdjacency(records: ConnectionRecord[]): Map<string, AdjEdge[]> {
  const adj = new Map<string, AdjEdge[]>()
  const add = (a: string, b: string, createdAt: string) => {
    const list = adj.get(a) ?? []
    if (!list.some((e) => e.peer === b)) list.push({ peer: b, createdAt })
    adj.set(a, list)
  }
  for (const r of records) {
    add(r.userLow, r.userHigh, r.createdAt)
    add(r.userHigh, r.userLow, r.createdAt)
  }
  return adj
}

export function edgeCreatedAt(a: string, b: string, records: ConnectionRecord[]): string | null {
  const low = a < b ? a : b
  const high = a < b ? b : a
  const row = records.find((r) => r.userLow === low && r.userHigh === high)
  return row?.createdAt ?? null
}

/** 谁邀请了该用户（接受邀请时与邀请人建立的首条边） */
export async function getInviterUserId(userId: string): Promise<string | null> {
  const rows = await loadAllConnections()
  for (const row of rows) {
    if (!row.viaInviteToken) continue
    if (row.userLow !== userId && row.userHigh !== userId) continue
    const invite = await getInvite(row.viaInviteToken)
    if (!invite || invite.inviterUserId === userId) continue
    return invite.inviterUserId
  }
  return null
}