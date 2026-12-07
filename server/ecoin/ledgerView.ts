import { getDb } from '@server/db/mongo'
import { getUserCardsByIds } from '@server/profile/cardRepository'
import type { LedgerItem } from '@/types/profileView'
import type { PurchaseLedgerEntry } from './wallet'

type PurchaseRow = { id: string; buyerId: string; targetUserId: string }

/** 收支明细：账本按 purchaseId 关联解锁记录，补出「和谁有关」 */
export async function listLedger(userId: string, limit = 100): Promise<LedgerItem[]> {
  const db = await getDb()
  const rows = await db
    .collection<PurchaseLedgerEntry>('ecoin_ledger')
    .find({ userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()

  const purchaseIds = [...new Set(rows.map((r) => r.purchaseId))]
  const purchases = await db
    .collection<PurchaseRow>('network_purchases')
    .find({ id: { $in: purchaseIds } })
    .toArray()
  const byId = new Map(purchases.map((p) => [p.id, p]))

  const counterpartIds = new Set<string>()
  for (const r of rows) {
    const p = byId.get(r.purchaseId)
    if (!p) continue
    counterpartIds.add(r.role === 'buyer' ? p.targetUserId : p.buyerId)
  }
  const cards = await getUserCardsByIds([...counterpartIds])

  return rows.map((r) => {
    const p = byId.get(r.purchaseId)
    const kind: LedgerItem['kind'] = r.kind ?? (p ? 'network_unlock' : r.role === 'buyer' ? 'public_account' : 'other')
    const cid = p ? (r.role === 'buyer' ? p.targetUserId : p.buyerId) : null
    return {
      id: r.id,
      kind,
      role: r.role,
      amount: r.amount,
      createdAt: r.createdAt,
      counterpart: cid ? { id: cid, name: cards.get(cid)?.displayName?.trim() || '用户' } : null,
    }
  })
}
