import { randomUUID } from 'node:crypto'
import { getDb } from '@server/db/mongo'
import {
  applyWalletDelta,
  appendPurchaseLedger,
  getWalletBalance,
  PLATFORM_WALLET_ID,
} from '@server/ecoin/wallet'
import { resolvePersonById } from '@server/network/people'
import { getUserCard, upsertUserCard, type UserCardDoc } from './cardRepository'

export const PLATFORM_USER_ID = PLATFORM_WALLET_ID
const FEE_MULTIPLIER = 2
const PLATFORM_SHARE_BPS = 2000

export type PublicAccountQuote = {
  fee: number
  networkValue: number
  platformFee: number
  netToSystem: number
  buyerBalance: number
  canAfford: boolean
  isPublic: boolean
}

function networkValueForUser(userId: string): Promise<number> {
  return resolvePersonById(userId).then((p) => {
    const v = p?.value?.totalValue
    return v && v > 0 ? v : 280
  })
}

export async function quotePublicAccount(userId: string): Promise<PublicAccountQuote> {
  const card = await getUserCard(userId)
  const networkValue = await networkValueForUser(userId)
  const fee = Math.max(176, Math.round(networkValue * FEE_MULTIPLIER))
  const platformFee = Math.floor((fee * PLATFORM_SHARE_BPS) / 10_000)
  const buyerBalance = await getWalletBalance(userId)
  return {
    fee,
    networkValue,
    platformFee,
    netToSystem: fee - platformFee,
    buyerBalance,
    canAfford: buyerBalance >= fee,
    isPublic: Boolean(card?.isPublicAccount),
  }
}

export async function enablePublicAccount(userId: string): Promise<{
  quote: PublicAccountQuote
  card: UserCardDoc
  buyerBalance: number
}> {
  const existing = await getUserCard(userId)
  if (!existing) throw new Error('请先完善名片')
  if (existing.isPublicAccount) throw new Error('已是公开账户')

  const quote = await quotePublicAccount(userId)
  if (!quote.canAfford) throw new Error('E-Coin 余额不足')

  // 原子扣款在前；再用「尚未公开」作条件翻转状态，并发的第二次请求会落空并退款
  await applyWalletDelta(userId, -quote.fee)
  const now = new Date().toISOString()
  let flipped = false
  try {
    const db = await getDb()
    const res = await db
      .collection<UserCardDoc>('user_cards')
      .updateOne(
        { userId, isPublicAccount: { $ne: true } },
        { $set: { isPublicAccount: true, publicAccountEnabledAt: now, updatedAt: now } },
      )
    flipped = res.matchedCount > 0
  } catch (e) {
    await applyWalletDelta(userId, quote.fee)
    throw e
  }
  if (!flipped) {
    await applyWalletDelta(userId, quote.fee)
    throw new Error('已是公开账户')
  }

  await applyWalletDelta(PLATFORM_USER_ID, quote.platformFee)
  const purchaseId = randomUUID()
  await appendPurchaseLedger([
    { purchaseId, userId, amount: -quote.fee, role: 'buyer', kind: 'public_account' },
    {
      purchaseId,
      userId: PLATFORM_USER_ID,
      amount: quote.platformFee,
      role: 'platform',
      kind: 'public_account',
    },
  ])

  const card = (await getUserCard(userId)) ?? { ...existing, isPublicAccount: true }
  const buyerBalance = await getWalletBalance(userId)
  return {
    quote: { ...quote, isPublic: true, buyerBalance, canAfford: buyerBalance >= quote.fee },
    card,
    buyerBalance,
  }
}

export async function disablePublicAccount(userId: string): Promise<UserCardDoc> {
  const existing = await getUserCard(userId)
  if (!existing) throw new Error('名片不存在')
  return upsertUserCard({
    ...existing,
    isPublicAccount: false,
    updatedAt: new Date().toISOString(),
  })
}