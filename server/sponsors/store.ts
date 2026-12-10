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
  const amount = Math.round((kind === 'read' ? sponsor.perRead : sponsor.perLike) * 100) / 100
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
    await db.collection('revenue_wallets').updateOne(
      { userId: authorId },
      { $inc: { balance: amount }, $set: { updatedAt: new Date().toISOString() } },
      { upsert: true },
    )
  } catch (e) {
    await db.collection('revenue_ledger').deleteOne({ id: ledgerId }).catch(() => {})
    throw e
  }
}

export async function getRevenueWallet(userId: string) {
  if (!mongoEnabled()) return { balance: 0, items: [], sponsor: null }
  const db = await getDb()
  const [wallet, rows, sponsor] = await Promise.all([
    db.collection<{ userId: string; balance: number }>('revenue_wallets').findOne({ userId }),
    db.collection('revenue_ledger').find({ userId }).sort({ createdAt: -1 }).limit(100).toArray(),
    ensureUserSponsor(userId),
  ])
  const withdrawals = await db.collection('withdrawals').find({ userId }).sort({ createdAt: -1 }).limit(50).toArray()
  return { balance: Math.round((wallet?.balance ?? 0) * 100) / 100, items: rows, withdrawals, sponsor }
}

export async function listWithdrawals() {
  if (!mongoEnabled()) return []
  const db = await getDb()
  const rows = await db.collection('withdrawals').find({}).sort({ createdAt: -1 }).limit(200).toArray()
  const userIds = [...new Set(rows.map((r) => String(r.userId)))]
  const users = await db.collection('users').find({ id: { $in: userIds } }).toArray()
  const names = new Map(users.map((u) => [u.id, u.displayName]))
  return rows.map((r) => ({ ...r, userName: names.get(String(r.userId)) ?? String(r.userId).slice(0, 8) }))
}

export async function reviewWithdrawal(id: string, action: 'approve' | 'reject' | 'paid') {
  if (!mongoEnabled()) throw new Error('当前环境不支持提现')
  const db = await getDb()
  const row = await db.collection<{ id: string; userId: string; amount: number; status: string }>('withdrawals').findOne({ id })
  if (!row) throw new Error('提现申请不存在')
  if (action === 'reject') {
    if (row.status !== 'pending' && row.status !== 'approved') throw new Error('当前状态不能驳回')
    await db.collection('revenue_wallets').updateOne(
      { userId: row.userId },
      { $inc: { balance: row.amount }, $set: { updatedAt: new Date().toISOString() } },
      { upsert: true },
    )
    await db.collection('revenue_ledger').insertOne({
      id: randomUUID(), userId: row.userId, kind: 'refund', amount: row.amount, createdAt: new Date().toISOString(),
    })
    await db.collection('withdrawals').updateOne({ id }, { $set: { status: 'rejected', reviewedAt: new Date().toISOString() } })
    return { ok: true, status: 'rejected' }
  }
  if (action === 'approve') {
    if (row.status !== 'pending') throw new Error('当前状态不能审核')
    await db.collection('withdrawals').updateOne({ id }, { $set: { status: 'approved', reviewedAt: new Date().toISOString() } })
    return { ok: true, status: 'approved' }
  }
  if (row.status !== 'approved') throw new Error('请先审核通过再标记已打款')
  await db.collection('withdrawals').updateOne({ id }, { $set: { status: 'paid', paidAt: new Date().toISOString() } })
  return { ok: true, status: 'paid' }
}

export async function withdrawRevenue(userId: string, amountRaw: number, account: string) {
  if (!mongoEnabled()) throw new Error('当前环境不支持提现')
  const amount = Math.round(amountRaw * 100) / 100
  if (amount < 100) throw new Error('满 100 元才能提现')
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
  try {
    await db.collection('withdrawals').insertOne({
      id, userId, amount, account: account.trim(), status: 'pending', createdAt: new Date().toISOString(),
    })
    await db.collection('revenue_ledger').insertOne({
      id: randomUUID(), userId, kind: 'withdraw', amount: -amount, createdAt: new Date().toISOString(),
    })
  } catch (e) {
    await db.collection('revenue_wallets').updateOne({ userId }, { $inc: { balance: amount } }).catch(() => {})
    throw e
  }
  return { id, balance: res.balance }
}
