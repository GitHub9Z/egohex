import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type WalletDoc = {
  userId: string
  balance: number
  updatedAt: string
}

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data')
const WALLETS_FILE = path.join(DATA_DIR, 'ecoin_wallets.json')

function defaultBalanceFor(userId: string): number {
  let h = 0
  for (let i = 0; i < userId.length; i++) h = (Math.imul(31, h) + userId.charCodeAt(i)) | 0
  return 12_000 + (Math.abs(h) % 8_000)
}

async function readFileWallets(): Promise<WalletDoc[]> {
  try {
    const raw = await readFile(WALLETS_FILE, 'utf8')
    return JSON.parse(raw) as WalletDoc[]
  } catch {
    await mkdir(DATA_DIR, { recursive: true })
    await writeFile(WALLETS_FILE, '[]', 'utf8')
    return []
  }
}

async function writeFileWallets(rows: WalletDoc[]) {
  await mkdir(DATA_DIR, { recursive: true })
  await writeFile(WALLETS_FILE, JSON.stringify(rows, null, 2), 'utf8')
}

export async function getWalletBalance(userId: string): Promise<number> {
  if (mongoEnabled()) {
    const db = await getDb()
    const row = await db.collection<WalletDoc>('ecoin_wallets').findOne({ userId })
    if (row) return Math.max(0, Math.round(row.balance))
    const seeded: WalletDoc = {
      userId,
      balance: defaultBalanceFor(userId),
      updatedAt: new Date().toISOString(),
    }
    await db.collection<WalletDoc>('ecoin_wallets').insertOne(seeded)
    return seeded.balance
  }

  const list = await readFileWallets()
  const existing = list.find((w) => w.userId === userId)
  if (existing) return Math.max(0, Math.round(existing.balance))
  const seeded: WalletDoc = {
    userId,
    balance: defaultBalanceFor(userId),
    updatedAt: new Date().toISOString(),
  }
  list.push(seeded)
  await writeFileWallets(list)
  return seeded.balance
}

async function setBalance(userId: string, balance: number): Promise<number> {
  const next = Math.max(0, Math.round(balance))
  const updatedAt = new Date().toISOString()
  if (mongoEnabled()) {
    const db = await getDb()
    await db.collection<WalletDoc>('ecoin_wallets').updateOne(
      { userId },
      { $set: { userId, balance: next, updatedAt } },
      { upsert: true },
    )
    return next
  }
  const list = await readFileWallets()
  const idx = list.findIndex((w) => w.userId === userId)
  const row: WalletDoc = { userId, balance: next, updatedAt }
  if (idx >= 0) list[idx] = row
  else list.push(row)
  await writeFileWallets(list)
  return next
}

export async function applyWalletDelta(userId: string, delta: number): Promise<number> {
  const current = await getWalletBalance(userId)
  const next = current + delta
  if (next < 0) throw new Error('E-Coin 余额不足')
  return setBalance(userId, next)
}

export type PurchaseLedgerEntry = {
  id: string
  purchaseId: string
  userId: string
  amount: number
  role: 'buyer' | 'inviter' | 'path' | 'target'
  createdAt: string
}

export async function appendPurchaseLedger(entries: Omit<PurchaseLedgerEntry, 'id' | 'createdAt'>[]) {
  const docs = entries.map((e) => ({
    ...e,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
  }))
  if (mongoEnabled()) {
    const db = await getDb()
    if (docs.length) await db.collection('ecoin_ledger').insertMany(docs)
    return
  }
  const file = path.join(DATA_DIR, 'ecoin_ledger.json')
  let list: PurchaseLedgerEntry[] = []
  try {
    list = JSON.parse(await readFile(file, 'utf8')) as PurchaseLedgerEntry[]
  } catch {
    list = []
  }
  list.push(...docs)
  await writeFile(file, JSON.stringify(list, null, 2), 'utf8')
}