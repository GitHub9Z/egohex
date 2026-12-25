import { scaledIncome, rule, sparkUnits } from '@/lib/miniBalance'
import { TRACKS, HZ, START_HOVER, newRun, startPower, flightUnits, type Starter, type Trace } from '@/lib/jetRun'
import { rideById, rollRides, RIDES, type Chassis, type RideId } from '@/lib/jetMounts'
import { emptyVault } from '@/lib/treasures'
import { exhibit, type Exhibit } from './miniVault'
import { emptyKit, enhance, gearStats, manageKit, manual, refundRetired, reward, type KitChange, type Supply } from './miniKit'
import { perksFor, type Perks } from './miniPerks'
import {
  transactLand,
  validName,
  type LandChange,
  type Landmark,
  type Estate,
  type PortView,
  type StationStyle,
} from './miniPort'
import {
  emptyAlbum,
  preserveUnlocks,
  openPacks,
  scenes,
  sceneOpen,
  albumSet,
  owned,
  tradeRates,
  type shopPage,
} from './miniAlbum'
import { DEFAULT_PACK, isPackId, packPrice, type PackId } from './miniPacks'
import { STARTER, type DrawCount, type BeastLook } from '@/lib/starBeast'

// Fixed order of the retired preset store. Never derive persisted IDs from the current catalog.
const legacyThemes =
  'lion abyss rally witch melon tomb vinyl chef crane lotus samurai peach clock orca scarab pirate comet cactus opera cocoa medusa magma pixel moth clown king reed snow'.split(
    ' ',
  )
export const UNIT = 10000
export const sparks = (units: number) => String(units / UNIT)
export function fresh() {
  return {
    best: TRACKS.map(() => 0),
    units: sparkUnits('initial'),
    vault:
      rule('slots') === 3
        ? emptyVault()
        : { ...emptyVault(), initialSlots: rule('slots'), slots: rule('slots') },
    sound: true,
    music: true,
    kit: emptyKit(),
    rides: [] as RideId[],
    skins: {} as Partial<Record<Chassis, RideId>>,
    callsign: undefined as number | undefined,
    outfits: [0],
    equipped: 0,
    flights: 0,
    album: emptyAlbum(),
    lots: [] as Estate[],
  }
}
// `tips` lists the pickups already explained on this device. It never leaves it.
export type Profile = ReturnType<typeof fresh> & { balanceRevision?: number; tips?: string[] }

// The WeChat economy is independent of the website's star ledger.
export const SEGMENT_TICKS = HZ * 45
export const equippedLook = (p: Profile): BeastLook => ({
  ...(p.album.worn ? albumSet(p.album.worn).parts : STARTER),
  scene: p.album.scene ?? STARTER.scene,
})
export function normalizeProfile(p: Profile) {
  p.album ??= emptyAlbum()
  p.album.sold ??= []
  p.album.shopCount ??= 0
  p.album.packStock ??= {}
  p.album.srPity ??= 0
  p.album.ssrPity ??= 0
  p.lots ??= []
  p.skins ??= {}
  p.kit ??= emptyKit()
  refundRetired(p)
  p.music ??= true
  // Import purchases once. These are shop items, so they never consume a flight pack.
  if (p.outfits?.length > 1 || p.equipped) {
    const a = p.album
    for (const i of p.outfits ?? []) {
      const skin = legacyThemes[i - 1]
      if (!Number.isInteger(i) || !skin) continue
      const key = [skin, skin, skin].join('/')
      if (!a.keys.includes(key)) {
        a.keys.push(key)
        a.shopCount++
      }
      if (p.equipped === i && !a.worn && owned(a, key)) a.worn = key
    }
    p.outfits = [0]
    p.equipped = 0
  }
  return p
}
export function activeRide(p: Profile, model: Chassis) {
  const selected = rideById(p.skins?.[model])
  if (selected?.model === model && (!selected.price || p.rides.includes(selected.id))) return selected
  return (
    RIDES.find((r) => r.model === model && p.rides.includes(r.id)) ??
    RIDES.find((r) => r.model === model && !r.price)!
  )
}
export function flightLoadout(
  p: Profile,
  buildings: Landmark[] = [],
  kit?: Supply[],
  hover?: number,
  // Health, cards and the dash ultimate, for clients from 1.9.
  rogue = false,
) {
  const a = p.album
  if (a.worn && !owned(a, a.worn)) throw new Error('无效穿戴')
  const perks = perksFor(equippedLook(p), rogue)
  // `hover` ticks of launch assist. Omitted for clients that do not ask for it.
  return {
    perks: kit ? enhance(perks, kit) : perks,
    buildings,
    ...(kit ? { kit } : {}),
    ...(hover ? { hover } : {}),
    ...(rogue ? { rogue } : {}),
  }
}
export type Loadout = ReturnType<typeof flightLoadout>
export function preparedRun(seed: number, track: number, loadout: Loadout) {
  const rogue = loadout.rogue === true
  // Cards change the run's own copy of the perks, never the stored loadout.
  const s = newRun(seed, undefined, track, true, true, rogue ? { ...loadout.perks } : loadout.perks, rogue)
  if (typeof loadout.hover === 'number') s.hoverUntil = Math.max(0, Math.min(START_HOVER, loadout.hover))
  const kit = loadout.kit ?? []
  s.tools = kit.filter(manual)
  if (s.hunt) s.hunt.expanded = true
  if (rogue) {
    const gear = gearStats(kit)
    s.maxHp = s.hp = rule('hp') + gear.hp + (loadout.perks.vitality ?? 0)
    s.armor = Math.min(rule('armorCap'), gear.armor + (loadout.perks.defense ?? 0))
    s.revive = kit.includes('revive')
    if (s.hunt) Object.assign(s.hunt, { gear: true, cap: gear.cap, keep: gear.carried })
  }
  if (kit.includes('armor')) s.shield = true
  if (kit.includes('boost')) {
    startPower(s, 'rush')
    s.paidPowerUntil = s.powerUntil
  }
  return s
}
export function payout(meters: number, coins: number, track: number, loadout?: Loadout) {
  if (!loadout?.kit) return scaledIncome(flightUnits(meters, coins, track, loadout?.perks))
  const { miles = 0, coin = 0 } = loadout.perks
  const base = Math.floor(
    (meters * sparkUnits('meter') * (100 + miles) + coins * sparkUnits('coin') * (100 + coin)) / 100,
  )
  return scaledIncome(Math.floor((base * Math.round(reward(track) * 100)) / 100))
}
export const creditMeters = (meters: number, perks?: Perks) =>
  Math.floor((meters * (100 + (perks?.miles ?? 0))) / 100)
export function creditProgress(p: Profile, meters: number, loadout?: Loadout) {
  p.album.meters += creditMeters(meters, loadout?.perks)
  if (p.balanceRevision) preserveUnlocks(p.album)
}
export const chestBonus = (meters: number) =>
  scaledIncome(
    UNIT *
      Math.min(
        rule('chestMax'),
        rule('chestBase') + rule('chestAdd') * Math.floor(meters / rule('chestStep')),
      ),
  ) / UNIT
export type Purchase =
  | LandChange
  | { kind: 'collect'; track: number }
  | { kind: 'sell' | 'buy'; key: string }
  | { kind: 'pack'; id: PackId }
  | { kind: 'open'; count: DrawCount; pack?: PackId }
  | { kind: 'wear'; key: string }
  | { kind: 'scene'; index: number }
  | { kind: 'outfit'; index: number }
  | { kind: 'skin' | 'ride'; id: RideId }
  | { kind: 'callsign'; choice: number }
  | KitChange
  | { kind: 'vault'; command: Exhibit }

export type Segment = Pick<Trace, 'id' | 'edges' | 'actions' | 'ticks'> & {
  from: number
  mode: 'save' | 'extract' | 'crash'
}
export type MiniPlatform = 'wechat' | 'douyin'
export type PilotIdentity = { name: string; avatarUrl: string }
export type IdentityProof = { rawData: string; signature: string }
export type RequestBody = { balanceRevision?: number } & (
  | { op: 'login'; code: string; apprenticeCode?: string }
  | { op: 'mentors'; command: import('./miniMentor').MentorAction }
  | { op: 'identity'; proof: IdentityProof | null; atLogin?: boolean }
  | { op: 'profile'; launch?: string }
  | { op: 'port'; track: number }
  | { op: 'shop'; page: number; part?: string }
  | { op: 'leaderboard'; track: number }
  | {
      op: 'start'
      track: number
      launch?: string
      starter?: Starter
      version: number
      rules?: 'precision' | 'gear' | 'kit' | 'rogue'
      // Clients from 1.8.9 hover at launch. Older ones never send it.
      assist?: 'hover'
    }
  | { op: 'change'; change: Purchase; version: number }
  | { op: 'segment'; segment: Segment }
)
export type Result = { extracted: boolean; units: number; bonus: number; record: boolean }
export type Rank = {
  pilot: string
  name?: string
  avatarUrl?: string
  meters: number
  look?: BeastLook
  ride?: RideId
  stations?: StationStyle[]
  scene?: BeastLook['scene']
}
export type GameReply = {
  balance?: import('./miniBalance').Balance
  now: number
  pilot: string
  identity?: PilotIdentity
  identityRemoved?: boolean
  version: number
  profile: Profile
  token?: string
  mentors?: import('./miniMentor').MentorBoard
  mentorNotice?: string
  mentorBound?: boolean
  invited?: boolean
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
  offline = false,
): string | undefined {
  const { album } = normalizeProfile(p)
  switch (change?.kind) {
    case 'build':
    case 'sellLand':
      return transactLand(p, change, undefined, undefined, !offline)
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
      const price = Math.round(tradeRates[albumSet(key).tier].buy * UNIT)
      if (p.units < price) return '火花不足'
      p.units -= price
      if (!album.keys.includes(key)) {
        album.keys.push(key)
        album.shopCount++
      }
      album.sold = album.sold.filter((k) => k !== key)
      return
    }
    case 'pack': {
      if (!isPackId(change.id) || change.id === DEFAULT_PACK) return '无效卡包'
      const stock = (album.packStock ??= {})
      if ((stock[change.id] ?? 0) >= 99) return '卡包库存已满'
      const price = Math.round(packPrice(change.id) * UNIT)
      if (p.units < price) return '火花不足'
      p.units -= price
      stock[change.id] = (stock[change.id] ?? 0) + 1
      return
    }
    case 'open': {
      if (!random) return '暂时无法开包'
      const pack = change.pack ?? DEFAULT_PACK
      if (!isPackId(pack)) return '无效卡包'
      const error = openPacks(album, change.count, random, stock, pack)
      if (error) return error
      p.rides.push(...rollRides(change.count, p.rides, random, rule('rideChance')))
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
      if (!Number.isInteger(change.index) || !scenes[change.index] || !sceneOpen(album, change.index))
        return '背景尚未解锁'
      album.scene = scenes[change.index].skin
      return
    case 'outfit':
      if (change.index !== 0) return '套装仅可通过开包或商店获得'
      album.worn = null
      return
    case 'callsign':
      if (!validName(change.choice)) return '无效昵称'
      p.callsign = change.choice
      return
    case 'ride': {
      const skin = rideById(change.id)
      if (!skin || (skin.price && !p.rides.includes(skin.id))) return '未拥有该皮肤'
      p.skins[skin.model] = skin.id
      return
    }
    case 'skin': {
      const skin = rideById(change.id)
      if (!skin?.price) return '无效龙骑外观'
      if (p.rides.includes(skin.id)) return
      const price = sparkUnits('skin_' + skin.id)
      if (p.units < price) return '火花不足'
      p.units -= price
      p.rides.push(skin.id)
      p.skins[skin.model] = skin.id
      return
    }
    case 'supply':
      return manageKit(p, change)
    case 'vault':
      return exhibit(p, change.command, now)
    default:
      return '无效操作'
  }
}
