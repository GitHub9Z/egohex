import type { Db } from 'mongodb'
import { fail } from '@server/errors'
import { baseline, factory, validateBalance, withBalance, type Balance } from '@/lib/miniBalance'
import { vaultYield } from '@/lib/treasures'
import { preserveUnlocks } from '@/lib/miniAlbum'
import type { Profile } from '@/lib/miniGame'

type Publication = Balance & {
  incomeMigration?: boolean
  _id: number
  publishedAt: number
  note: string
  changes: number
}
const versions = (db: Db) => db.collection<Publication>('minigame_balance')
const initial: Publication = { ...factory, _id: 0, publishedAt: 0, note: '初始配置', changes: 0 }
// Mark the first reduced-rate interval once, without repricing old flights or offline vault time.
export async function ensureIncomeRevision(db: Db) {
  const prev = await latest(db)
  if (prev.values.incomePct !== undefined) return
  const revision = prev.revision + 1
  const values = { ...baseline, ...prev.values }
  try {
    await versions(db).insertOne({
      _id: revision,
      revision,
      values,
      incomeMigration: true,
      changes: 1,
      publishedAt: Math.max(Date.now(), prev.publishedAt + 1),
      note: '1.8.0 · 火花发放比例调整为 ' + values.incomePct + '%',
    })
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error
  }
}
export function flightBalance(balance?: Balance): Balance {
  if (balance?.values.incomePct !== undefined) return balance
  return { revision: balance?.revision ?? 0, values: { ...balance?.values, incomePct: 100 } }
}
export async function latest(db: Db): Promise<Publication> {
  return (await versions(db).findOne({}, { sort: { _id: -1 } })) ?? initial
}
export function snapshot({ revision, values }: Balance): Balance {
  return { revision, values: { incomePct: baseline.incomePct, ...values } }
}
// A 1.7 client reads individual prices, and cannot apply incomePct. Translate only
// the response it displays. Replay and wallet writes always use the server snapshot.
const legacyIncomeKeys = Object.keys(baseline).filter((key) =>
  /^(reward[0-3]|chest(Base|Add|Max)|pass\d+|sellS{0,2}R|(?:price|daily)_.+)$/.test(key),
)
export function legacyBalance(balance: Balance): Balance {
  const pct = balance.values.incomePct ?? 100
  if (pct === 100) return balance
  const values: Record<string, number> = { ...balance.values, incomePct: 100 }
  for (const key of legacyIncomeKeys) {
    const raw = values[key] ?? baseline[key]
    values[key] = Math.floor((Math.round(raw * 10000) * pct) / 100) / 10000
  }
  return { revision: balance.revision, values }
}
export async function history(db: Db) {
  const rows = await versions(db).find().sort({ _id: -1 }).limit(12).toArray()
  return [...rows, initial].map(({ revision, values, note, changes, publishedAt }) => ({
    revision,
    values,
    note,
    changes,
    publishedAt,
  }))
}

export type Publish = { expected: number; values: unknown; note: string }
export async function publish(db: Db, data: Partial<Publish>, now = Date.now()) {
  const error = validateBalance(data.values)
  if (error) fail(400, error)
  if (typeof data.note !== 'string' || !data.note.trim() || data.note.length > 100)
    fail(400, '请输入 1 至 100 字的调参说明')
  const prev = await latest(db)
  const stale = () => fail(409, '已有人发布新版本，请刷新后核对')
  if (data.expected !== prev.revision) return stale()
  const values = { ...baseline, ...(data.values as Record<string, number>) }
  const changes = Object.keys(baseline).filter(
    (k) => (prev.values[k] ?? baseline[k]) !== (values[k] ?? baseline[k]),
  ).length
  if (!changes) fail(400, '没有数值变化')
  const revision = prev.revision + 1
  const row: Publication = {
    _id: revision,
    revision,
    values,
    changes,
    note: data.note.trim(),
    publishedAt: Math.max(prev.publishedAt + 1, now),
  }
  // Append-only _id is the CAS. Two editors cannot both publish over the same revision.
  try {
    await versions(db).insertOne(row)
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return stale()
    throw e
  }
  return row
}

// Accumulate the old rate up to each publication, including multiple changes while offline.
// Called on a snapshot. A later successful player CAS persists the new cursor.
export async function syncProfile(db: Db, profile: Profile, config: Publication, now: number) {
  const start = profile.balanceRevision ?? 0
  if (start >= config.revision) return
  let previous: Balance = start ? ((await versions(db).findOne({ _id: start })) ?? factory) : factory
  const history =
    start + 1 === config.revision
      ? [config]
      : await versions(db)
          .find({ _id: { $gt: start, $lte: config.revision } })
          .sort({ _id: 1 })
          .toArray()
  const v = profile.vault
  for (const next of history) {
    withBalance(
      next.incomeMigration || next.values.incomePct === undefined ? flightBalance(previous) : previous,
      () => {
        preserveUnlocks(profile.album)
        const through = Math.min(now, next.publishedAt)
        if (v.shelf.length && through > v.at) {
          v.accrued = vaultYield(v, through, true).accrued
          v.at = through
        }
      },
    )
    previous = next
  }
  profile.balanceRevision = config.revision
  // Lowering the carry limit returns surplus items to stock without consuming them.
  profile.kit.packed = profile.kit.packed.slice(0, config.values.capacity ?? baseline.capacity)
}
