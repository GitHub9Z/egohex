import type { Db } from 'mongodb'
import { fail } from '@server/errors'
import { baseline, factory, validateBalance, withBalance, type Balance } from '@/lib/miniBalance'
import { vaultYield } from '@/lib/treasures'
import { preserveUnlocks } from '@/lib/miniAlbum'
import type { Profile } from '@/lib/miniGame'

type Publication = Balance & {
  incomeMigration?: boolean
  // Set on a revision the server published to adopt new code defaults.
  migration?: string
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
// 1.9 tripled exhibit yields and station visitor rewards, tripled the minimum
// unclaimed exhibit cap so a shelf accrues for as many days as before, lengthened
// tools and ultimates, and priced items by colour. These are the 1.8.8 defaults of
// every value it changed.
const RETUNE = 'minigame-balance-1.9.0'
const before: Record<string, number> = {
  manual_rush: 3, manual_magnet: 6, drop_magnet: 4.3, manual_double: 6, drop_double: 4.3,
  manual_slow: 5, drop_slow: 3.2, manual_stream: 6, drop_stream: 3.4,
  skill_bike: 108, skill_ray: 228, skill_drake: 150, skill_mech: 144, skill_gravity: 216, skill_blink: 156,
  pass1: 0.02, pass2: 0.05, pass3: 0.1, pass4: 0.13, pass5: 0.16, pass6: 0.19, pass7: 0.22, pass8: 0.25, pass9: 0.28, pass10: 0.32,
  daily_leaf: 0.02, daily_bottle: 0.016, daily_cog: 0.018, daily_acorn: 0.013, daily_kite: 0.023, daily_sprig: 0.025,
  daily_compass: 0.05, daily_crystal: 0.058, daily_bell: 0.042, daily_anchor: 0.037, daily_pearl: 0.063, daily_ice: 0.054,
  daily_hourglass: 0.095, daily_egg: 0.12, daily_wing: 0.115, daily_moon: 0.135, daily_mask: 0.108, daily_potion: 0.156,
  daily_crown: 0.26, daily_phoenix: 0.31, daily_planet: 0.24, daily_harp: 0.23, daily_chalice: 0.29, daily_key: 0.21,
  daily_heart: 0.4, daily_sword: 0.48, daily_eye: 0.45, daily_ember: 0.53, daily_trident: 0.38, daily_rose: 0.62,
  yieldCap: 1,
  tool_boost: 0.18, tool_armor: 0.28, tool_radar: 0.16, tool_core: 0.24, tool_lens: 0.2, tool_wing: 0.3,
}
// Publish once on top of the live revision. A value still at its 1.8.8 default
// moves to the new default. A value tuned in the console stays as it is.
export async function ensureRetunedDefaults(db: Db, now = Date.now()) {
  const done = db.collection<{ _id: string; completedAt: Date }>('schema_migrations')
  if (await done.findOne({ _id: RETUNE })) return
  // A concurrent publication takes the revision number first. Rebase on it.
  for (let attempt = 0; attempt < 3; attempt++) {
    if (!(await versions(db).findOne({ migration: RETUNE }, { projection: { _id: 1 } }))) {
      const prev = await latest(db)
      const values: Record<string, number> = { ...baseline, ...prev.values }
      const keys = Object.keys(before).filter((key) => values[key] === before[key])
      // A database created from 1.8.9 defaults has nothing to adopt.
      if (keys.length) {
        for (const key of keys) values[key] = baseline[key]
        const revision = prev.revision + 1
        try {
          await versions(db).insertOne({
            _id: revision,
            revision,
            values,
            migration: RETUNE,
            changes: keys.length,
            publishedAt: Math.max(now, prev.publishedAt + 1),
            note: '1.9.0 · 展品与航站收益 ×3，道具与大招加长，道具按品质定价',
          })
        } catch (error) {
          if ((error as { code?: number }).code === 11000) continue
          throw error
        }
      }
    }
    // Later console edits back to an old value must not be adopted again.
    await done.updateOne({ _id: RETUNE }, { $setOnInsert: { completedAt: new Date(now) } }, { upsert: true })
    return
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
