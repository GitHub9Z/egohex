import { TRACKS, HZ, type Starter, type Trace } from '@/lib/jetRun'
import { rideById, rollRides, type RideId } from '@/lib/jetMounts'
import { emptyVault, updateVault, type VaultAction } from '@/lib/treasures'
import { perksFor, type Perks } from './miniPerks'
import { transactLand, type LandChange, type Landmark, type Estate, type PortView } from './miniPort'
import {
  emptyAlbum,
  openPacks,
  scenes,
  sceneGoal,
  albumSet,
  owned,
  tradeRates,
  type shopPage,
} from './miniAlbum'
import { STARTER, THEMES, themeLooks, type DrawCount, type BeastLook } from '@/lib/starBeast'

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
    album: emptyAlbum(),
    lots: [] as Estate[],
  }
}
export type Profile = ReturnType<typeof fresh>

// The WeChat economy is independent of the website's star ledger.
export const SEGMENT_TICKS = HZ * 45
export const equippedLook = (p: Profile): BeastLook => ({
  ...(p.album.worn ? albumSet(p.album.worn).parts : outfits[p.equipped].look),
  scene: p.album.scene ?? STARTER.scene,
})
export function normalizeProfile(p: Profile) {
  p.album ??= emptyAlbum()
  p.album.sold ??= []
  p.album.shopCount ??= 0
  p.lots ??= []
  return p
}
export function flightLoadout(p: Profile, buildings: Landmark[] = []) {
  const a = p.album
  if ((a.worn && !owned(a, a.worn)) || !p.outfits.includes(p.equipped)) throw new Error('无效穿戴')
  return { perks: perksFor(equippedLook(p)), buildings }
}
export type Loadout = ReturnType<typeof flightLoadout>
export const creditMeters = (meters: number, perks?: Perks) =>
  Math.floor((meters * (100 + (perks?.miles ?? 0))) / 100)
export function creditProgress(p: Profile, meters: number, loadout?: Loadout) {
  p.album.meters += creditMeters(meters, loadout?.perks)
}
export const chestBonus = (meters: number) => Math.min(5, 1 + Math.floor(meters / 500))
export type Purchase =
  | LandChange
  | { kind: 'collect'; track: number }
  | { kind: 'sell' | 'buy'; key: string }
  | { kind: 'open'; count: DrawCount }
  | { kind: 'wear'; key: string }
  | { kind: 'scene'; index: number }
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
  | { op: 'port'; track: number }
  | { op: 'shop'; page: number; part?: string }
  | { op: 'leaderboard'; track: number }
  | { op: 'start'; track: number; starter: Starter; version: number; rules?: 'precision' | 'gear' }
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
  ticket?: { id: string; seed: number; precision?: boolean; loadout?: Loadout }
  shop?: ReturnType<typeof shopPage>
  port?: PortView
  receipt?: Result
  leaders?: Rank[]
}

// Prices and rewards are derived from the catalog, never supplied by the player.
export function changeInventory(
  p: Profile,
  change: Purchase,
  now: number,
  random?: (limit: number) => number,
  stock?: readonly string[],
): string | undefined {
  const { album } = normalizeProfile(p)
  switch (change?.kind) {
    case 'build':
    case 'sellLand':
      return transactLand(p, change)
    case 'sell': {
      const { key } = change
      if (typeof key !== 'string' || !owned(album, key)) return '未获得该套装'
      if (key === album.worn) return '请先换下套装'
      album.sold = [...album.sold, key]
      p.units += Math.round(tradeRates[albumSet(key).tier].sell * UNIT)
      return
    }
    case 'buy': {
      const { key } = change
      if (typeof key !== 'string' || !(stock ?? album.sold).includes(key)) return '该款未上架'
      if (owned(album, key)) return '已拥有'
      const price = tradeRates[albumSet(key).tier].buy * UNIT
      if (p.units < price) return '火花不足'
      p.units -= price
      if (!album.keys.includes(key)) {
        album.keys.push(key)
        album.shopCount++
      }
      album.sold = album.sold.filter((k) => k !== key)
      return
    }
    case 'open': {
      if (!random) return '暂时无法开包'
      const error = openPacks(album, change.count, random, stock)
      if (error) return error
      p.rides.push(...rollRides(change.count, p.rides, random))
      return
    }
    case 'wear':
      if (typeof change.key !== 'string' || !owned(album, change.key)) return '未获得该套装'
      album.worn = change.key
      return
    case 'scene':
      if (change.index === -1) {
        album.scene = null
        return
      }
      if (!Number.isInteger(change.index) || !scenes[change.index] || album.meters < sceneGoal(change.index))
        return '背景尚未解锁'
      album.scene = scenes[change.index].skin
      return
    case 'outfit': {
      const index = change.index
      if (!Number.isInteger(index) || !outfits[index]) return '无效装扮'
      if (!p.outfits.includes(index)) {
        const price = outfits[index].price * UNIT
        if (p.units < price) return '火花不足'
        p.units -= price
        p.outfits.push(index)
      }
      album.worn = null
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
