import { restoreLots, validName } from '@/lib/miniPort'
import { restoreAlbum } from '@/lib/miniAlbum'
import { rideById } from '@/lib/jetMounts'
import { capacity, RETIRED, supplyIds } from '@/lib/miniKit'
import { emptyVault, RELICS, SHELF_SIZE, type Vault } from '@/lib/treasures'
import { fresh, normalizeProfile, type Profile } from '@/lib/miniGame'
export { fresh, sparks, UNIT, type Profile } from '@/lib/miniGame'

export const storageKey = 'jet.local.v1'
const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

function readVault(value: Vault): Vault {
  if (!value || !count(value.version) || !count(value.at) || !count(value.accrued)) return emptyVault()
  const v: Vault = { ...emptyVault(), version: value.version, at: value.at, accrued: value.accrued }
  for (const id of RELICS) {
    const n = value.stock?.[id]
    if (count(n)) v.stock[id] = n
  }
  if (count(value.slots) && value.slots > SHELF_SIZE) v.slots = value.slots
  const left = { ...v.stock }
  if (Array.isArray(value.shelf))
    for (const id of value.shelf) {
      if (v.shelf.length >= (v.slots ?? SHELF_SIZE)) break
      if (RELICS.includes(id) && left[id]) {
        left[id]!--
        v.shelf.push(id)
      }
    }
  return v
}
export function restore(raw: unknown): Profile {
  const data: Profile = fresh()
  if (!raw || typeof raw !== 'object') return data
  const p = raw as Partial<Profile>
  data.album = restoreAlbum(p.album)
  data.lots = restoreLots(p.lots, false)
  if (count(p.units)) data.units = p.units
  if (count(p.flights)) data.flights = p.flights
  data.sound = p.sound !== false
  if (Array.isArray(p.tips))
    data.tips = [...new Set(p.tips.filter((t) => typeof t === 'string' && t.length <= 16))].slice(0, 64)
  data.music = p.music !== false
  for (const id of supplyIds) {
    const n = p.kit?.stock?.[id]
    if (count(n)) data.kit.stock[id] = n
  }
  // Keep retired tools for one refund in normalizeProfile.
  for (const id of RETIRED) {
    const n = (p.kit?.stock as Record<string, unknown> | undefined)?.[id]
    if (count(n)) (data.kit.stock as Record<string, number>)[id] = n
  }
  if (Array.isArray(p.kit?.packed))
    data.kit.packed = [
      ...new Set(p.kit.packed.filter((id) => supplyIds.includes(id) && data.kit.stock[id])),
    ].slice(0, capacity())
  data.best = data.best.map((_, i) => {
    const n = p.best?.[i]
    return count(n) ? n : 0
  })
  if (p.vault) data.vault = readVault(p.vault)
  if (Array.isArray(p.rides)) data.rides = [...new Set(p.rides.filter((id) => rideById(id)?.price))]
  if (p.callsign !== undefined && validName(p.callsign)) data.callsign = p.callsign
  for (const [model, id] of Object.entries(p.skins ?? {})) {
    const ride = rideById(id)
    if (ride && model === ride.model && (!ride.price || data.rides.includes(ride.id)))
      data.skins[ride.model] = ride.id
  }
  if (Array.isArray(p.outfits)) data.outfits = [0, ...p.outfits.filter((i) => count(i) && i > 0)]
  if (count(p.equipped) && data.outfits.includes(p.equipped)) data.equipped = p.equipped
  return normalizeProfile(data)
}
