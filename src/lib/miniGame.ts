import { TRACKS, HZ, type Starter, type Trace } from '@/lib/jetRun'
import { rideById, type RideId } from '@/lib/jetMounts'
import { emptyVault, updateVault, type VaultAction } from '@/lib/treasures'
import { STARTER, THEMES, themeLooks } from '@/lib/starBeast'

export const outfits = [
  { look: STARTER, name: '极地先遣', price: 0 },
  ...themeLooks.map((look, i) => ({ look, name: THEMES[look.head], price: 1 + Math.floor(i / 4) })),
]
export const UNIT = 10000
export const sparks = (units: number) => String(units / UNIT)
export function fresh() {
  return {
    best: TRACKS.map(() => 0),
    units: 0,
    vault: emptyVault(),
    sound: true,
    rides: [] as RideId[],
    outfits: [0],
    equipped: 0,
    flights: 0,
  }
}
export type Profile = ReturnType<typeof fresh>

// The WeChat economy is independent of the website's star ledger.
export const SEGMENT_TICKS = HZ * 45
export type Purchase =
  | { kind: 'outfit'; index: number }
  | { kind: 'skin'; id: RideId }
  | { kind: 'vault'; command: VaultAction }

export type Segment = Pick<Trace, 'id' | 'edges' | 'actions' | 'ticks'> & {
  from: number
  mode: 'save' | 'extract' | 'crash'
}
export type RequestBody =
  | { op: 'login'; code: string }
  | { op: 'profile' }
  | { op: 'leaderboard'; track: number }
  | { op: 'start'; track: number; starter: Starter; version: number }
  | { op: 'change'; change: Purchase; version: number }
  | { op: 'segment'; segment: Segment }

export type Result = { extracted: boolean; units: number; bonus: number; record: boolean }
export type Rank = { pilot: string; meters: number }
export type GameReply = {
  now: number
  pilot: string
  version: number
  profile: Profile
  token?: string
  ticket?: { id: string; seed: number }
  receipt?: Result
  leaders?: Rank[]
}

// Prices and rewards are derived from the catalog, never supplied by the player.
export function changeInventory(p: Profile, change: Purchase, now: number): string | undefined {
  switch (change?.kind) {
    case 'outfit': {
      const index = change.index
      if (!Number.isInteger(index) || !outfits[index]) return '无效装扮'
      if (!p.outfits.includes(index)) {
        const price = outfits[index].price * UNIT
        if (p.units < price) return '火花不足'
        p.units -= price
        p.outfits.push(index)
      }
      p.equipped = index
      return
    }
    case 'skin': {
      const skin = rideById(change.id)
      if (!skin?.price) return '无效龙骑外观'
      if (p.rides.includes(skin.id)) return
      const price = skin.price * UNIT
      if (p.units < price) return '火花不足'
      p.units -= price
      p.rides.push(skin.id)
      return
    }
    case 'vault': {
      const command = change.command
      if (!['display', 'remove', 'sell', 'claim'].includes(command?.action)) return '无效宝物操作'
      const result = updateVault(p.vault, command, now)
      if (!result.vault) return result.error
      p.vault = result.vault
      p.units += result.units
      return
    }
    default:
      return '无效操作'
  }
}
