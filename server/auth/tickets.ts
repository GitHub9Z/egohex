import { randomBytes } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'

type Ticket = { token: string; phone: string; expiresAt: Date }

const mem = new Map<string, Ticket>()

export async function issueLoginTicket(phone: string): Promise<string> {
  const token = randomBytes(24).toString('base64url')
  const expiresAt = new Date(Date.now() + 10 * 60_000)
  if (mongoEnabled()) {
    const db = await getDb()
    await db.collection<Ticket>('auth_tickets').insertOne({ token, phone, expiresAt })
  } else {
    mem.set(token, { token, phone, expiresAt })
  }
  return token
}

export async function consumeLoginTicket(token: string): Promise<string | null> {
  if (!token) return null
  if (mongoEnabled()) {
    const db = await getDb()
    const row = await db.collection<Ticket>('auth_tickets').findOne({ token })
    if (!row) return null
    await db.collection<Ticket>('auth_tickets').deleteOne({ token })
    return row.expiresAt.getTime() > Date.now() ? row.phone : null
  }
  const row = mem.get(token)
  mem.delete(token)
  return row && row.expiresAt.getTime() > Date.now() ? row.phone : null
}
