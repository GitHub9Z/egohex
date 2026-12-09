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

export const PLATFORM_WALLET_ID = '__egohex_platform__'
export const ESCROW_WALLET_ID = '__egohex_escrow__'

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data')
const WALLETS_FILE = path.join(DATA_DIR, 'ecoin_wallets.json')

function defaultBalanceFor(userId: string): number {
  if (userId === PLATFORM_WALLET_ID) return 0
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

async function walletsCol() {
  const db = await getDb()
  return db.collection<WalletDoc>('ecoin_wallets')
}

/** 首次访问时按初始额度建钱包；upsert 保证并发下只建一份 */
async function ensureMongoWallet(userId: string): Promise<void> {
  const col = await walletsCol()
  try {
    await col.updateOne(
      { userId },
      {
        $setOnInsert: {
          userId,
          balance: defaultBalanceFor(userId),
          updatedAt: new Date().toISOString(),
        },
      },
      { upsert: true },
    )
  } catch (e) {
    if ((e as { code?: number }).code !== 11000) throw e
  }
}

export async function getWalletBalance(userId: string): Promise<number> {
  if (mongoEnabled()) {
    await ensureMongoWallet(userId)
    const row = await (await walletsCol()).findOne({ userId })
    return Math.max(0, Math.round(row?.balance ?? 0))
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

/**
 * 原子增减余额。扣款用「余额 >= 金额」作为更新条件，
 * 并发请求不会读到同一个旧余额而重复扣款或互相覆盖。
 */
export async function applyWalletDelta(userId: string, delta: number): Promise<number> {
  const amount = Math.round(delta)
  if (mongoEnabled()) {
    await ensureMongoWallet(userId)
    const col = await walletsCol()
    const filter = amount < 0 ? { userId, balance: { $gte: -amount } } : { userId }
    const res = await col.findOneAndUpdate(
      filter,
      { $inc: { balance: amount }, $set: { updatedAt: new Date().toISOString() } },
      { returnDocument: 'after' },
    )
    if (!res) throw new Error('EHC 余额不足')
    return Math.max(0, Math.round(res.balance))
  }

  // 文件存储只用于本地无 Mongo 的开发模式，不考虑并发
  const current = await getWalletBalance(userId)
  const next = current + amount
  if (next < 0) throw new Error('EHC 余额不足')
  const list = await readFileWallets()
  const idx = list.findIndex((w) => w.userId === userId)
  const row: WalletDoc = { userId, balance: next, updatedAt: new Date().toISOString() }
  if (idx >= 0) list[idx] = row
  else list.push(row)
  await writeFileWallets(list)
  return next
}

export type LedgerKind = 'network_unlock' | 'public_account'

export type PurchaseLedgerEntry = {
  id: string
  purchaseId: string
  userId: string
  amount: number
  role: 'buyer' | 'inviter' | 'path' | 'target' | 'platform'
  kind?: LedgerKind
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
