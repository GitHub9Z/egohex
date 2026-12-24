import { rule, sparkUnits } from '@/lib/miniBalance'
import type { Perks } from './miniPerks'
import type { Profile } from './miniGame'
import { albumSet, owned, tradeRates } from './miniAlbum'

export const capacity = () => rule('capacity')
// Items are graded like treasures: 1 green, 2 blue, 3 purple, 4 gold, 5 red.
export const TIER_NAMES = ['绿', '蓝', '紫', '金', '红'] as const
export const TIER_COLORS = ['#44f594', '#4abaff', '#cf80ff', '#ffcf32', '#ff4759'] as const
export type KitIcon =
  | 'engine'
  | 'armor'
  | 'bubble'
  | 'dragon'
  | 'rune'
  | 'flag'
  | 'revive'
  | `${'helm' | 'vest' | 'bag'}${1 | 2 | 3 | 4 | 5}`
export type GearKind = 'helm' | 'vest' | 'pack'
type Entry = {
  name: string
  icon: KitIcon
  tier: number
  mode: '起飞' | '被动' | '装备'
  readonly price: number
  readonly hint: string
  kind?: GearKind
  level?: number
}
const consumables = {
  radar: {
    name: '探宝雷达',
    icon: 'bubble',
    tier: 1,
    get price() {
      return sparkUnits('tool_radar')
    },
    mode: '被动',
    get hint() {
      return '宝物拾取范围 +' + rule('radar') + 'px'
    },
  },
  boost: {
    name: '弹射引擎',
    icon: 'engine',
    tier: 2,
    get price() {
      return sparkUnits('tool_boost')
    },
    mode: '起飞',
    get hint() {
      return '开局无敌冲刺 ' + rule('boost') + ' 秒'
    },
  },
  lens: {
    name: '聚焦镜',
    icon: 'rune',
    tier: 2,
    get price() {
      return sparkUnits('tool_lens')
    },
    mode: '被动',
    hint: '射击宝物守卫时伤害 ×2',
  },
  core: {
    name: '龙能核心',
    icon: 'dragon',
    tier: 3,
    get price() {
      return sparkUnits('tool_core')
    },
    mode: '被动',
    get hint() {
      return '骑上坐骑时龙能 +' + rule('core') + '%'
    },
  },
  armor: {
    name: '护盾舱',
    icon: 'armor',
    tier: 3,
    get price() {
      return sparkUnits('tool_armor')
    },
    mode: '起飞',
    hint: '起飞自带一层护盾',
  },
  wing: {
    name: '远航翼',
    icon: 'flag',
    tier: 4,
    get price() {
      return sparkUnits('tool_wing')
    },
    mode: '被动',
    get hint() {
      return '里程收益及进度 +' + rule('wing') + '%'
    },
  },
  revive: {
    name: '复苏芯片',
    icon: 'revive',
    tier: 5,
    get price() {
      return sparkUnits('tool_revive')
    },
    mode: '被动',
    get hint() {
      return '受到致命伤害时恢复 ' + rule('reviveHp') + '% 生命，一次'
    },
  },
} satisfies Record<string, Entry>
const gearNames: Record<GearKind, string[]> = {
  helm: ['轻型头盔', '标准头盔', '精英头盔', '龙骑头盔', '传说头盔'],
  vest: ['轻型护甲', '标准护甲', '精英护甲', '龙骑护甲', '传说护甲'],
  pack: ['小背包', '标准背包', '大背包', '龙骑背包', '传说背包'],
}
export type GearId = `${GearKind}${1 | 2 | 3 | 4 | 5}`
export const GEAR_KINDS = Object.keys(gearNames) as GearKind[]
const gear = {} as Record<GearId, Entry>
for (const kind of GEAR_KINDS)
  gearNames[kind].forEach((name, i) => {
    const id = (kind + (i + 1)) as GearId
    gear[id] = {
      name,
      icon: ((kind === 'pack' ? 'bag' : kind) + (i + 1)) as KitIcon,
      tier: i + 1,
      mode: '装备',
      kind,
      level: i + 1,
      get price() {
        return sparkUnits('tool_' + id)
      },
      get hint() {
        const value = rule(kind + 'Stat' + (i + 1))
        return kind === 'helm' ? '生命上限 +' + value : kind === 'vest' ? '伤害减免 ' + value + '%' : '可带回 ' + value + ' 件宝物'
      },
    }
  })
export type Supply = keyof typeof consumables | GearId
export const supplies: Record<Supply, Entry> = { ...consumables, ...gear }
export const supplyIds = Object.keys(supplies) as Supply[]
export const gearOf = (id: string) => (supplies as Partial<Record<string, Entry>>)[id]?.kind
// Tools cast by hand were retired in 1.9. Flights from 1.8 clients still replay them.
export const RETIRED = ['rush', 'magnet', 'double', 'slow', 'stream', 'shield'] as const
export const manual = (id: string) => (RETIRED as readonly string[]).includes(id)
const priceOf = (id: string) => (supplies as Partial<Record<string, Entry>>)[id]?.price ?? 0
export const kitValue = (kit: readonly string[]) => kit.reduce((n, id) => n + priceOf(id), 0)
export type KitChange = { kind: 'supply'; id: Supply; action: 'buy' | 'pack' | 'unpack' }
// One helmet, one armour and one backpack at most. Packing another swaps it in.
function packOne(packed: Supply[], id: Supply) {
  const kind = gearOf(id)
  const same = kind ? packed.findIndex((other) => gearOf(other) === kind) : -1
  if (same >= 0) {
    packed[same] = id
    return true
  }
  if (packed.length >= capacity()) return false
  packed.push(id)
  return true
}
export function manageKit(p: Profile, { id, action }: KitChange) {
  if (!supplyIds.includes(id)) return '无效道具'
  const { packed, stock } = p.kit
  if (action === 'unpack') {
    const i = packed.indexOf(id)
    if (i < 0) return '未携带'
    packed.splice(i, 1)
    return
  }
  if (action === 'buy') {
    const cost = supplies[id].price
    if (p.units < cost) return '火花不足'
    p.units -= cost
    stock[id] = (stock[id] ?? 0) + 1
    if (!packed.includes(id)) packOne(packed, id)
    return
  }
  if (action !== 'pack' || !stock[id]) return '请先购买'
  if (packed.includes(id)) return '已携带'
  if (!packOne(packed, id)) return '最多携带 ' + capacity() + ' 件'
}
export const gateValue = (track: number) => sparkUnits('gate' + track)
export const reward = (track: number) => rule('reward' + track)
export function gearValue(p: Profile) {
  const { album } = p
  const suit =
    album.worn && owned(album, album.worn) ? Math.round(tradeRates[albumSet(album.worn).tier].buy * 10000) : 0
  return suit + kitValue(p.kit.packed)
}
export const emptyKit = () => ({ stock: {} as Partial<Record<Supply, number>>, packed: [] as Supply[] })
export function canLaunch(p: Profile, track: number) {
  const { stock, packed } = p.kit
  if (!Number.isInteger(track) || track < 0 || track >= 4) return '无效航线'
  if (
    packed.length > capacity() ||
    new Set(packed).size !== packed.length ||
    !packed.every((id) => supplyIds.includes(id) && Number.isSafeInteger(stock[id]) && stock[id]! > 0)
  )
    return '道具库存异常'
  if (GEAR_KINDS.some((kind) => packed.filter((id) => gearOf(id) === kind).length > 1))
    return '同类装备只能携带一件'
  if (gearValue(p) < gateValue(track)) return '装备价值不足'
}
export function spendKit(p: Profile) {
  const packed = p.kit.packed
  for (const id of packed) p.kit.stock[id] = p.kit.stock[id]! - 1
  p.kit.packed = []
  return packed
}
// Worn gear survives an extraction and is packed again for the next flight.
export function returnGear(p: Profile, kit: readonly string[] = []) {
  const back = kit.filter((id): id is GearId => !!gearOf(id))
  for (const id of back) {
    p.kit.stock[id] = (p.kit.stock[id] ?? 0) + 1
    if (!p.kit.packed.includes(id)) packOne(p.kit.packed, id)
  }
  return back
}
// Refund retired hand-cast tools once, at the current price, and unpack them.
export function refundRetired(p: Profile) {
  const stock = p.kit.stock as Record<string, number | undefined>
  for (const id of RETIRED) {
    const n = stock[id]
    if (n === undefined) continue
    if (Number.isSafeInteger(n) && n > 0) p.units += n * sparkUnits('tool_' + id)
    delete stock[id]
  }
  p.kit.packed = p.kit.packed.filter((id) => !manual(id))
}
export function gearStats(kit: readonly string[]) {
  let hp = 0,
    armor = 0,
    cap = rule('bag0'),
    carried = 0
  for (const id of kit) {
    const level = (supplies as Partial<Record<string, Entry>>)[id]?.level
    const kind = gearOf(id)
    if (!kind || !level) continue
    carried++
    if (kind === 'helm') hp += rule('helmStat' + level)
    else if (kind === 'vest') armor += rule('vestStat' + level)
    else cap = Math.max(cap, rule('packStat' + level))
  }
  return { hp, armor, cap, carried }
}
export function enhance(perks: Perks, kit: readonly string[]) {
  const p = { ...perks }
  if (kit.includes('radar')) p.loot = (p.loot ?? 0) + rule('radar')
  if (kit.includes('core')) p.charge = Math.min(100, (p.charge ?? 0) + rule('core'))
  if (kit.includes('lens')) p.aim = (p.aim ?? 0) + rule('lens')
  if (kit.includes('wing')) p.miles = (p.miles ?? 0) + rule('wing')
  return p
}
