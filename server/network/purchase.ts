import { randomUUID } from 'node:crypto'
import { getUserCard } from '@server/profile/cardRepository'
import { findUserById } from '@server/auth/store'
import { applyWalletDelta, appendPurchaseLedger, getWalletBalance } from '@server/ecoin/wallet'
import { isBlockedEitherWay } from '@server/social/blocks'
import { notify } from '@server/social/notifications'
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
  if (await isBlockedEitherWay(buyerId, targetUserId)) throw new Error('当前无法与对方建立联系')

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

/** 同一买家对同一目标的解锁请求串行化，避免连点或并发请求重复扣款 */
async function withPurchaseLock<T>(buyerId: string, targetUserId: string, fn: () => Promise<T>): Promise<T> {
  if (!mongoEnabled()) return fn()
  const db = await getDb()
  const locks = db.collection<{ _id: string; expiresAt: Date }>('purchase_locks')
  const _id = `${buyerId}:${targetUserId}`
  try {
    await locks.insertOne({ _id, expiresAt: new Date(Date.now() + 60_000) })
  } catch (e) {
    if ((e as { code?: number }).code === 11000) throw new Error('解锁处理中，请勿重复提交')
    throw e
  }
  try {
    return await fn()
  } finally {
    await locks.deleteOne({ _id }).catch(() => {})
  }
}

export async function executeNetworkPurchase(
  buyerId: string,
  targetUserId: string,
): Promise<PurchaseResult> {
  return withPurchaseLock(buyerId, targetUserId, async () => {
    const quote = await quoteNetworkPurchase(buyerId, targetUserId)
    if (!quote.canAfford) throw new Error('E-Coin 余额不足')

    const purchaseId = randomUUID()

    // 先原子扣款：余额不足会在这里失败，后续步骤都不会执行
    await applyWalletDelta(buyerId, -quote.price)

    const credited: SplitLine[] = []
    try {
      for (const line of quote.splits) {
        if (line.amount <= 0) continue
        await applyWalletDelta(line.userId, line.amount)
        credited.push(line)
      }
      await appendPurchaseLedger([
        { purchaseId, userId: buyerId, amount: -quote.price, role: 'buyer', kind: 'network_unlock' },
        ...credited.map((line) => ({
          purchaseId,
          userId: line.userId,
          amount: line.amount,
          role: line.role,
          kind: 'network_unlock' as const,
        })),
      ])
      await connectUsers(buyerId, targetUserId)
      await savePurchaseRecord({
        id: purchaseId,
        buyerId,
        targetUserId,
        price: quote.price,
        pathUserIds: quote.pathUserIds,
        splits: quote.splits,
      })
    } catch (e) {
      // 扣款后的步骤失败：撤回已入账的分成并退款，尽量不留下半成品
      for (const line of credited) {
        await applyWalletDelta(line.userId, -line.amount).catch((err) =>
          console.error('[purchase] rollback split failed', purchaseId, line.userId, err),
        )
      }
      await applyWalletDelta(buyerId, quote.price).catch((err) =>
        console.error('[purchase] refund failed', purchaseId, buyerId, err),
      )
      throw e
    }

    // 被解锁的人收到「解锁」通知（金额写在通知里）；引荐人、链路好友收到「分成到账」
    const targetIncome = credited.find((l) => l.role === 'target')
    void notify({
      userId: targetUserId,
      type: 'unlock',
      actorId: buyerId,
      amount: targetIncome?.amount,
      link: `/u/${encodeURIComponent(buyerId)}`,
    })
    for (const line of credited) {
      if (line.role === 'target') continue
      void notify({ userId: line.userId, type: 'income', actorId: buyerId, amount: line.amount, link: '/wallet' })
    }

    const buyerBalance = await getWalletBalance(buyerId)
    return { purchaseId, quote, buyerBalance, connected: true }
  })
}