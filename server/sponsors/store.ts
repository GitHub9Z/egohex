import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { applyWalletDelta, getWalletBalance } from '@server/ecoin/wallet'

export type SponsorDoc = {
  id: string
  name: string
  logo: string
  perRead: number
  perLike: number
  active: boolean
}

export const DEFAULT_SPONSORS: SponsorDoc[] = [
  { id: 'nike', name: 'Nike', logo: '/sponsors/nike.svg', perRead: 1, perLike: 5, active: true },
  { id: 'adidas', name: 'adidas', logo: '/sponsors/adidas.svg', perRead: 1, perLike: 5, active: true },
  { id: 'apple', name: 'Apple', logo: '/sponsors/apple.svg', perRead: 1, perLike: 5, active: true },
  { id: 'samsung', name: 'Samsung', logo: '/sponsors/samsung.svg', perRead: 1, perLike: 5, active: true },
  { id: 'sony', name: 'Sony', logo: '/sponsors/sony.svg', perRead: 1, perLike: 5, active: true },
  { id: 'netflix', name: 'Netflix', logo: '/sponsors/netflix.svg', perRead: 1, perLike: 5, active: true },
  { id: 'starbucks', name: 'Starbucks', logo: '/sponsors/starbucks.svg', perRead: 1, perLike: 5, active: true },
  { id: 'mcdonalds', name: "McDonald's", logo: '/sponsors/mcdonalds.svg', perRead: 1, perLike: 5, active: true },
  { id: 'spotify', name: 'Spotify', logo: '/sponsors/spotify.svg', perRead: 1, perLike: 5, active: true },
  { id: 'cocacola', name: 'Coca-Cola', logo: '/sponsors/cocacola.svg', perRead: 1, perLike: 5, active: true },
]

async function sponsorsCol() {
  const db = await getDb()
  return db.collection<SponsorDoc>('sponsors')
}

function inEhc(rate: number, kind: 'read' | 'like'): number {
  const n = Number(rate)
  if (!Number.isFinite(n) || n <= 0) return kind === 'read' ? 1 : 5
  // 旧数据是人民币元，迁移到 EHC 时按阅读 1 / 点赞 5 处理
  if (n < 1) return kind === 'read' ? 1 : 5
  return Math.max(1, Math.round(n))
}

export async function listSponsors(): Promise<SponsorDoc[]> {
  if (!mongoEnabled()) return DEFAULT_SPONSORS
  const col = await sponsorsCol()
  if ((await col.countDocuments()) === 0) {
    await col.insertMany(DEFAULT_SPONSORS)
  }
  const rows = await col.find({}).sort({ createdAt: 1 } as never).toArray().catch(async () => col.find({}).toArray())
  return rows.map((s) => ({ ...s, perRead: inEhc(s.perRead, 'read'), perLike: inEhc(s.perLike, 'like') }))
}

export async function saveSponsors(rows: SponsorDoc[]): Promise<SponsorDoc[]> {
  if (!mongoEnabled()) return DEFAULT_SPONSORS
  const col = await sponsorsCol()
  for (const row of rows) {
    await col.updateOne(
      { id: row.id },
      { $set: { name: row.name, logo: row.logo, perRead: row.perRead, perLike: row.perLike, active: row.active } },
      { upsert: true },
    )
  }
  return listSponsors()
}

/** 每个用户首次展示时随机绑定一个赞助商 */
export async function ensureUserSponsor(userId: string): Promise<SponsorDoc | null> {
  if (!mongoEnabled()) return null
  const db = await getDb()
  const card = await db.collection('user_cards').findOne({ userId })
  const sponsors = (await listSponsors()).filter((s) => s.active)
  if (!sponsors.length) return null
  const bound = card?.sponsorId ? sponsors.find((s) => s.id === card.sponsorId) : null
  if (bound) return bound
  const chosen = sponsors[Math.floor(Math.random() * sponsors.length)]!
  await db.collection('user_cards').updateOne({ userId }, { $set: { sponsorId: chosen.id } })
  return chosen
}

export async function getSponsorById(id: string): Promise<SponsorDoc | null> {
  return (await listSponsors()).find((s) => s.id === id) ?? null
}

export type RevenueKind = 'read' | 'like'

/** 批量读取赞助商绑定；读路径不写库，缺失时用稳定 hash 兜底展示 */
export async function sponsorMapForUsers(userIds: string[]): Promise<Map<string, SponsorDoc>> {
  const out = new Map<string, SponsorDoc>()
  if (!mongoEnabled() || !userIds.length) return out
  const db = await getDb()
  const [cards, sponsors] = await Promise.all([
    db.collection<{ userId: string; sponsorId?: string }>('user_cards').find({ userId: { $in: userIds } }).toArray(),
    listSponsors(),
  ])
  const active = sponsors.filter((s) => s.active)
  if (!active.length) return out
  const byId = new Map(active.map((s) => [s.id, s]))
  for (const userId of userIds) {
    const card = cards.find((c) => c.userId === userId)
    const bound = card?.sponsorId ? byId.get(card.sponsorId) : undefined
    if (bound) out.set(userId, bound)
    else {
      let h = 0
      for (let i = 0; i < userId.length; i++) h = (Math.imul(31, h) + userId.charCodeAt(i)) | 0
      out.set(userId, active[Math.abs(h) % active.length]!)
    }
  }
  return out
}

export async function creditSponsorRevenue(
  authorId: string,
  postId: string,
  kind: 'read' | 'like',
  actorId: string,
): Promise<void> {
  if (!mongoEnabled()) return
  const sponsor = await ensureUserSponsor(authorId)
  if (!sponsor) return
  const amount = Math.max(1, Math.round(kind === 'read' ? sponsor.perRead : sponsor.perLike))
  if (amount <= 0) return
  const db = await getDb()
  const ledgerId = randomUUID()
  try {
    await db.collection('revenue_ledger').insertOne({
      id: ledgerId,
      userId: authorId,
      sponsorId: sponsor.id,
      postId,
      kind,
      actorId,
      amount,
      createdAt: new Date().toISOString(),
    })
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return
    throw e
  }
  try {
    await applyWalletDelta(authorId, amount)
  } catch (e) {
    await db.collection('revenue_ledger').deleteOne({ id: ledgerId }).catch(() => {})
    throw e
  }
}

export async function getRevenueWallet(userId: string) {
  if (!mongoEnabled()) return { balance: 0, items: [], sponsor: null }
  const db = await getDb()
  // 旧现金钱包只做一次迁移：余额按 1:1 换成 EHC，之后不再使用
  const legacy = await db.collection<{ userId: string; balance: number }>('revenue_wallets').findOne({ userId })
  if (legacy?.balance && legacy.balance > 0) {
    const amount = Math.max(1, Math.round(legacy.balance))
    try {
      await applyWalletDelta(userId, amount)
      await db.collection('revenue_wallets').updateOne({ userId }, { $set: { balance: 0 } })
    } catch {
      /* 迁移失败时保留旧余额，避免丢失 */
    }
  }
  const [balance, rows, sponsor] = await Promise.all([
    getWalletBalance(userId),
    db.collection('revenue_ledger').find({ userId }).sort({ createdAt: -1 }).limit(100).toArray(),
    ensureUserSponsor(userId),
  ])
  return { balance, items: rows, sponsor }
}
