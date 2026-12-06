import { randomUUID } from 'node:crypto'
import { getUserCard } from '@server/profile/cardRepository'
import { findUserById } from '@server/auth/store'
import { applyWalletDelta, appendPurchaseLedger, getWalletBalance } from '@server/ecoin/wallet'
import { resolvePersonById } from './people'
import { connectUsers, listPeerIds } from './repository'
import { getInviterUserId, loadAllConnections } from './connectionGraph'
import { findBestPurchasePath } from './pathfind'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const INVITER_SHARE_BPS = 1500
const PATH_SHARE_BPS = 2500

export type SplitLine = {
  userId: string
  name: string
  amount: number
  role: 'inviter' | 'path' | 'target'
}

export type PurchaseQuote = {
  targetUserId: string
  targetName: string
  price: number
  pathUserIds: string[]
  pathNames: string[]
  splits: SplitLine[]
  buyerBalance: number
  canAfford: boolean
}

export type PurchaseResult = {
  purchaseId: string
  quote: PurchaseQuote
  buyerBalance: number
  connected: boolean
}

const PURCHASES_FILE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../data/network_purchases.json',
)

async function resolveName(userId: string, buyerId: string): Promise<string> {
  if (userId === buyerId) return '你'
  const card = await getUserCard(userId)
  const user = await findUserById(userId)
  return (card?.displayName || user?.displayName || '用户').trim() || '用户'
}

async function priceForTarget(targetUserId: string): Promise<number> {
  const person = await resolvePersonById(targetUserId)
  if (person?.value?.totalValue) {
    return Math.max(88, Math.round(person.value.totalValue * 0.12))
  }
  return 280
}

async function targetIsPublicDiscoverable(targetUserId: string): Promise<boolean> {
  const card = await getUserCard(targetUserId)
  return Boolean(card?.isPublicAccount)
}

/** 公开账户：图中无常规路径，按「你 → 对方」直连报价 */
async function quoteDirectToPublicTarget(
  buyerId: string,
  targetUserId: string,
): Promise<PurchaseQuote> {
  const price = await priceForTarget(targetUserId)
  const inviterId = await getInviterUserId(targetUserId)
  const pathUserIds = [buyerId, targetUserId]

  const nameById = new Map<string, string>()
  for (const id of pathUserIds) {
    nameById.set(id, await resolveName(id, buyerId))
  }
  if (inviterId && !nameById.has(inviterId)) {
    nameById.set(inviterId, await resolveName(inviterId, buyerId))
  }

  const splits = buildSplits(price, pathUserIds, buyerId, targetUserId, inviterId, nameById)
  const buyerBalance = await getWalletBalance(buyerId)

  return {
    targetUserId,
    targetName: nameById.get(targetUserId) ?? '对方',
    price,
    pathUserIds,
    pathNames: pathUserIds.map((id) => nameById.get(id) ?? '…'),
    splits,
    buyerBalance,
    canAfford: buyerBalance >= price,
  }
}

function buildSplits(
  price: number,
  pathUserIds: string[],
  buyerId: string,
  targetId: string,
  inviterId: string | null,
  nameById: Map<string, string>,
): SplitLine[] {
  const inviterAmount = inviterId ? Math.floor((price * INVITER_SHARE_BPS) / 10_000) : 0
  const pathPool = Math.floor((price * PATH_SHARE_BPS) / 10_000)
  const intermediates = pathUserIds.filter((id) => id !== buyerId && id !== targetId)
  const perPath =
    intermediates.length > 0 ? Math.floor(pathPool / intermediates.length) : 0

  const lines: SplitLine[] = []

  if (inviterId && inviterAmount > 0) {
    lines.push({
      userId: inviterId,
      name: nameById.get(inviterId) ?? '邀请人',
      amount: inviterAmount,
      role: 'inviter',
    })
  }

  for (const id of intermediates) {
    if (perPath <= 0) continue
    lines.push({
      userId: id,
      name: nameById.get(id) ?? '好友',
      amount: perPath,
      role: 'path',
    })
  }

  const distributed = lines.reduce((s, l) => s + l.amount, 0)
  lines.push({
    userId: targetId,
    name: nameById.get(targetId) ?? '对方',
    amount: Math.max(0, price - distributed),
    role: 'target',
  })

  return lines
}

export async function quoteNetworkPurchase(
  buyerId: string,
  targetUserId: string,
): Promise<PurchaseQuote> {
  if (buyerId === targetUserId) throw new Error('不能解锁自己的人脉')

  const peers = await listPeerIds(buyerId)
  if (peers.includes(targetUserId)) {
    throw new Error('已是好友，无需解锁')
  }

  const records = await loadAllConnections()
  const path = findBestPurchasePath(buyerId, targetUserId, records)
  if (!path) {
    if (await targetIsPublicDiscoverable(targetUserId)) {
      return quoteDirectToPublicTarget(buyerId, targetUserId)
    }
    throw new Error('当前人脉图中无法触达对方')
  }

  const price = await priceForTarget(targetUserId)
  const inviterId = await getInviterUserId(targetUserId)

  const nameById = new Map<string, string>()
  for (const id of path.userIds) {
    nameById.set(id, await resolveName(id, buyerId))
  }
  if (inviterId && !nameById.has(inviterId)) {
    nameById.set(inviterId, await resolveName(inviterId, buyerId))
  }

  const splits = buildSplits(price, path.userIds, buyerId, targetUserId, inviterId, nameById)
  const buyerBalance = await getWalletBalance(buyerId)

  return {
    targetUserId,
    targetName: nameById.get(targetUserId) ?? '对方',
    price,
    pathUserIds: path.userIds,
    pathNames: path.userIds.map((id) => nameById.get(id) ?? '…'),
    splits,
    buyerBalance,
    canAfford: buyerBalance >= price,
  }
}

async function savePurchaseRecord(row: {
  id: string
  buyerId: string
  targetUserId: string
  price: number
  pathUserIds: string[]
  splits: SplitLine[]
}) {
  const doc = { ...row, createdAt: new Date().toISOString() }
  if (mongoEnabled()) {
    const db = await getDb()
    await db.collection('network_purchases').insertOne(doc)
    return
  }
  await mkdir(path.dirname(PURCHASES_FILE), { recursive: true })
  let list: unknown[] = []
  try {
    list = JSON.parse(await readFile(PURCHASES_FILE, 'utf8')) as unknown[]
  } catch {
    list = []
  }
  list.push(doc)
  await writeFile(PURCHASES_FILE, JSON.stringify(list, null, 2), 'utf8')
}

export async function executeNetworkPurchase(
  buyerId: string,
  targetUserId: string,
): Promise<PurchaseResult> {
  const quote = await quoteNetworkPurchase(buyerId, targetUserId)
  if (!quote.canAfford) throw new Error('E-Coin 余额不足')

  const purchaseId = randomUUID()

  await applyWalletDelta(buyerId, -quote.price)

  const ledger: Parameters<typeof appendPurchaseLedger>[0] = [
    { purchaseId, userId: buyerId, amount: -quote.price, role: 'buyer' },
  ]

  for (const line of quote.splits) {
    await applyWalletDelta(line.userId, line.amount)
    ledger.push({
      purchaseId,
      userId: line.userId,
      amount: line.amount,
      role: line.role,
    })
  }

  await appendPurchaseLedger(ledger)
  await connectUsers(buyerId, targetUserId)
  await savePurchaseRecord({
    id: purchaseId,
    buyerId,
    targetUserId,
    price: quote.price,
    pathUserIds: quote.pathUserIds,
    splits: quote.splits,
  })

  const buyerBalance = await getWalletBalance(buyerId)

  return {
    purchaseId,
    quote,
    buyerBalance,
    connected: true,
  }
}