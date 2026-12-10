import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type SponsorDoc = {
  id: string
  name: string
  logo: string
  perRead: number
  perLike: number
  active: boolean
}

export const DEFAULT_SPONSORS: SponsorDoc[] = [
  { id: 'nike', name: 'Nike', logo: '/sponsors/nike.svg', perRead: 0.02, perLike: 0.1, active: true },
  { id: 'adidas', name: 'adidas', logo: '/sponsors/adidas.svg', perRead: 0.02, perLike: 0.1, active: true },
  { id: 'apple', name: 'Apple', logo: '/sponsors/apple.svg', perRead: 0.02, perLike: 0.1, active: true },
  { id: 'samsung', name: 'Samsung', logo: '/sponsors/samsung.svg', perRead: 0.02, perLike: 0.1, active: true },
  { id: 'sony', name: 'Sony', logo: '/sponsors/sony.svg', perRead: 0.02, perLike: 0.1, active: true },
  { id: 'netflix', name: 'Netflix', logo: '/sponsors/netflix.svg', perRead: 0.02, perLike: 0.1, active: true },
  { id: 'starbucks', name: 'Starbucks', logo: '/sponsors/starbucks.svg', perRead: 0.02, perLike: 0.1, active: true },
  { id: 'mcdonalds', name: "McDonald's", logo: '/sponsors/mcdonalds.svg', perRead: 0.02, perLike: 0.1, active: true },
  { id: 'spotify', name: 'Spotify', logo: '/sponsors/spotify.svg', perRead: 0.02, perLike: 0.1, active: true },
  { id: 'cocacola', name: 'Coca-Cola', logo: '/sponsors/cocacola.svg', perRead: 0.02, perLike: 0.1, active: true },
]

async function sponsorsCol() {
  const db = await getDb()
  return db.collection<SponsorDoc>('sponsors')
}

export async function listSponsors(): Promise<SponsorDoc[]> {
  if (!mongoEnabled()) return DEFAULT_SPONSORS
  const col = await sponsorsCol()
  if ((await col.countDocuments()) === 0) {
    await col.insertMany(DEFAULT_SPONSORS)
  }
  return col.find({}).sort({ createdAt: 1 } as never).toArray().catch(async () => col.find({}).toArray())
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

export type RevenueKind = 'read' | 'like' | 'withdraw'

export async function creditSponsorRevenue(
  authorId: string,
  postId: string,
  kind: 'read' | 'like',
): Promise<void> {
  if (!mongoEnabled()) return
  const sponsor = await ensureUserSponsor(authorId)
  if (!sponsor) return
  const amount = Math.round((kind === 'read' ? sponsor.perRead : sponsor.perLike) * 100) / 100
  if (amount <= 0) return
  const db = await getDb()
  await db.collection('revenue_wallets').updateOne(
    { userId: authorId },
    { $inc: { balance: amount }, $set: { updatedAt: new Date().toISOString() } },
    { upsert: true },
  )
  await db.collection('revenue_ledger').insertOne({
    id: randomUUID(),
    userId: authorId,
    sponsorId: sponsor.id,
    postId,
    kind,
    amount,
    createdAt: new Date().toISOString(),
  })
}

export async function getRevenueWallet(userId: string) {
  if (!mongoEnabled()) return { balance: 0, items: [], sponsor: null }
  const db = await getDb()
  const [wallet, rows, sponsor] = await Promise.all([
    db.collection<{ userId: string; balance: number }>('revenue_wallets').findOne({ userId }),
    db.collection('revenue_ledger').find({ userId }).sort({ createdAt: -1 }).limit(100).toArray(),
    ensureUserSponsor(userId),
  ])
  return { balance: Math.round((wallet?.balance ?? 0) * 100) / 100, items: rows, sponsor }
}

export async function withdrawRevenue(userId: string, amountRaw: number, account: string) {
  if (!mongoEnabled()) throw new Error('当前环境不支持提现')
  const amount = Math.round(amountRaw * 100) / 100
  if (amount <= 0) throw new Error('提现金额不正确')
  if (!account.trim()) throw new Error('请填写收款账号')
  const db = await getDb()
  const res = await db.collection('revenue_wallets').findOneAndUpdate(
    { userId, balance: { $gte: amount } },
    { $inc: { balance: -amount }, $set: { updatedAt: new Date().toISOString() } },
    { returnDocument: 'after' },
  )
  if (!res) throw new Error('可提现余额不足')
  const id = randomUUID()
  await db.collection('withdrawals').insertOne({
    id, userId, amount, account: account.trim(), status: 'pending', createdAt: new Date().toISOString(),
  })
  await db.collection('revenue_ledger').insertOne({
    id: randomUUID(), userId, kind: 'withdraw', amount: -amount, createdAt: new Date().toISOString(),
  })
  return { id, balance: res.balance }
}
