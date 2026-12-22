import { restoreLots } from '@/lib/miniPort'
import { restoreAlbum } from '@/lib/miniAlbum'
import { rideById } from '@/lib/jetMounts'
import { emptyVault, TREASURE_IDS, SHELF_SIZE, type Vault } from '@/lib/treasures'
import { fresh, outfits, type Profile } from '@/lib/miniGame'
export { fresh, outfits, sparks, UNIT, type Profile } from '@/lib/miniGame'

export const storageKey = 'jet.local.v1'
const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

function readVault(value: Vault): Vault {
  if (!value || !count(value.version) || !count(value.at) || !count(value.accrued)) return emptyVault()
  const v: Vault = { ...emptyVault(), version: value.version, at: value.at, accrued: value.accrued }
  for (const id of TREASURE_IDS) {
    const n = value.stock?.[id]
    if (count(n)) v.stock[id] = n
  }
  if (Array.isArray(value.shelf))
    v.shelf = [...new Set(value.shelf.filter((id) => TREASURE_IDS.includes(id) && v.stock[id]))].slice(
      0,
      SHELF_SIZE,
    )
  return v
}
export function restore(raw: unknown): Profile {
  const data = fresh()
  if (!raw || typeof raw !== 'object') return data
  const p = raw as Partial<Profile>
  data.album = restoreAlbum(p.album)
  data.lots = restoreLots(p.lots)
  if (count(p.units)) data.units = p.units
  if (count(p.flights)) data.flights = p.flights
  data.sound = p.sound !== false
  data.best = data.best.map((_, i) => {
    const n = p.best?.[i]
    return count(n) ? n : 0
  })
  if (p.vault) data.vault = readVault(p.vault)
  if (Array.isArray(p.rides)) data.rides = [...new Set(p.rides.filter((id) => rideById(id)?.price))]
  if (Array.isArray(p.outfits))
    data.outfits = [...new Set([0, ...p.outfits.filter((id) => count(id) && outfits[id])])]
  if (count(p.equipped) && data.outfits.includes(p.equipped)) data.equipped = p.equipped
  return data
}
