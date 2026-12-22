import { emptyVault, updateVault, type Vault, type VaultAction } from '@/lib/treasures'
import { authoritiesByUser } from '@server/influence/ledger'
import { interestView } from './interest'
import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import type { TaskLedger } from './tasks'

type Ledger = TaskLedger & { vault?: Vault }
const ledger = async () => (await getDb()).collection<Ledger>('star_progress')

export async function readVault(userId: string, now = new Date()) {
  const row = await (await ledger()).findOne({ _id: userId }, { projection: { vault: 1 } })
  // The first extraction creates only the stock counters and revision.
  return { userId, vault: { ...emptyVault(), ...row?.vault }, now: +now }
}
// The constellation and task page share one versioned balance, separate from saleable stock.
export async function readExhibit(userId: string, now = new Date()) {
  const db = await getDb()
  const [view, authority, progress] = await Promise.all([
    readVault(userId, now),
    authoritiesByUser(db, [userId]),
    db.collection<Ledger>('star_progress').findOne({ _id: userId }, { projection: { interest: 1 } }),
  ])
  return {
    ...view,
    interest: await interestView(userId, authority.get(userId) ?? 0, now, progress?.interest),
  }
}
export async function changeVault(
  userId: string,
  command: VaultAction & { version: number },
  now = new Date(),
) {
  if (!Number.isSafeInteger(command?.version) || command.version < 1) fail(400, '无效的展示柜版本')
  const { vault } = await readVault(userId, now)
  if (vault.version !== command.version) fail(409, '宝物已变动，请刷新')
  const result = updateVault(vault, command, +now)
  if (!result.vault) fail(409, result.error)
  const entry = result.units
    ? { amount: result.units / 10000, title: result.title, at: now.toISOString() }
    : undefined
  // Stock, accrued interest, wallet balance and history must all change together.
  const saved = await (
    await ledger()
  ).updateOne(
    { _id: userId, 'vault.version': vault.version },
    {
      $set: { vault: result.vault },
      ...(entry
        ? {
            $inc: { treasureUnits: result.units },
            $push: { treasureEntries: { $each: [entry], $slice: -300 } },
          }
        : {}),
    },
  )
  if (!saved.matchedCount) fail(409, '宝物已变动，请刷新')
  return { userId, vault: result.vault, now: +now, entry }
}
