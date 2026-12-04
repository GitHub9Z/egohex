import { randomUUID } from 'node:crypto'
import { applyWalletDelta, appendPurchaseLedger, getWalletBalance } from '@server/ecoin/wallet'
import { resolvePersonById } from '@server/network/people'
import { getUserCard, upsertUserCard, type UserCardDoc } from './cardRepository'

export const PLATFORM_USER_ID = '__egohex_platform__'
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

  await applyWalletDelta(userId, -quote.fee)
  await applyWalletDelta(PLATFORM_USER_ID, quote.platformFee)

  const purchaseId = randomUUID()
  await appendPurchaseLedger([
    { purchaseId, userId, amount: -quote.fee, role: 'buyer' },
    { purchaseId, userId: PLATFORM_USER_ID, amount: quote.platformFee, role: 'target' },
  ])

  const card = await upsertUserCard({
    ...existing,
    isPublicAccount: true,
    publicAccountEnabledAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  })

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