import { randomBytes } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type InviteRecord = {
  token: string
  inviterUserId: string
  inviterName: string
  createdAt: string
}

const DATA_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/invites.json')

function newToken() {
  return randomBytes(6).toString('base64url')
}

async function readFileInvites(): Promise<InviteRecord[]> {
  try {
    const raw = await readFile(DATA_FILE, 'utf8')
    return JSON.parse(raw) as InviteRecord[]
  } catch {
    await mkdir(path.dirname(DATA_FILE), { recursive: true })
    await writeFile(DATA_FILE, '[]', 'utf8')
    return []
  }
}

async function writeFileInvites(rows: InviteRecord[]) {
  await writeFile(DATA_FILE, JSON.stringify(rows, null, 2), 'utf8')
}

export async function createInvite(inviterUserId: string, inviterName: string): Promise<InviteRecord> {
  const token = newToken()
  const row: InviteRecord = {
    token,
    inviterUserId,
    inviterName: inviterName.trim().slice(0, 24) || '好友',
    createdAt: new Date().toISOString(),
  }

  if (mongoEnabled()) {
    const db = await getDb()
    await db.collection<InviteRecord>('invites').insertOne(row)
    return row
  }

  const list = await readFileInvites()
  list.push(row)
  await writeFileInvites(list)
  return row
}

export async function getInvite(token: string): Promise<InviteRecord | null> {
  if (!token.trim()) return null
  if (mongoEnabled()) {
    const db = await getDb()
    return db.collection<InviteRecord>('invites').findOne({ token })
  }
  const list = await readFileInvites()
  return list.find((r) => r.token === token) ?? null
}