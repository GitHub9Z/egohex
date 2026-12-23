import { rule, sparkUnits } from '@/lib/miniBalance'
import type { Perks } from './miniPerks'
import type { Profile } from './miniGame'
import { albumSet, owned, tradeRates } from './miniAlbum'

export const capacity = () => rule('capacity')
export const supplies = {
  boost: {
    name: '弹射引擎',
    icon: 'engine',
    get price() {
      return sparkUnits('tool_boost')
    },
    mode: '起飞',
    get hint() {
      return '开局冲刺 ' + rule('boost') + ' 秒'
    },
  },
  armor: {
    name: '护盾舱',
    icon: 'armor',
    get price() {
      return sparkUnits('tool_armor')
    },
    mode: '起飞',
    hint: '抵消一次碰撞',
  },
  radar: {
    name: '探宝雷达',
    icon: 'bubble',
    get price() {
      return sparkUnits('tool_radar')
    },
    mode: '被动',
    get hint() {
      return '宝物拾取范围 +' + rule('radar') + 'px'
    },
  },
  core: {
    name: '龙能核心',
    icon: 'dragon',
    get price() {
      return sparkUnits('tool_core')
    },
    mode: '被动',
    get hint() {
      return '初始龙能 +' + rule('core') + '%'
    },
  },
  lens: {
    name: '聚焦镜',
    icon: 'rune',
    get price() {
      return sparkUnits('tool_lens')
    },
    mode: '被动',
    get hint() {
      return '符文准心 +' + rule('lens') + 'px'
    },
  },
  wing: {
    name: '远航翼',
    icon: 'flag',
    get price() {
      return sparkUnits('tool_wing')
    },
    mode: '被动',
    get hint() {
      return '里程收益及进度 +' + rule('wing') + '%'
    },
  },
  rush: {
    name: '破障冲刺',
    icon: 'rush',
    get price() {
      return sparkUnits('tool_rush')
    },
    mode: '手动',
    get hint() {
      return '无敌冲刺 ' + rule('manual_rush') + ' 秒'
    },
  },
  magnet: {
    name: '强力磁场',
    icon: 'magnet',
    get price() {
      return sparkUnits('tool_magnet')
    },
    mode: '手动',
    get hint() {
      return '吸引金币和宝物 ' + rule('manual_magnet') + ' 秒'
    },
  },
  double: {
    get name() {
      return rule('double') === 2 ? '双倍金币' : '金币倍增'
    },
    icon: 'double',
    get price() {
      return sparkUnits('tool_double')
    },
    mode: '手动',
    get hint() {
      return '金币 ×' + rule('double') + ' · ' + rule('manual_double') + ' 秒'
    },
  },
  slow: {
    name: '时空缓流',
    icon: 'slow',
    get price() {
      return sparkUnits('tool_slow')
    },
    mode: '手动',
    get hint() {
      return '减缓飞行速度 ' + rule('manual_slow') + ' 秒'
    },
  },
  stream: {
    name: '星屑航道',
    icon: 'stream',
    get price() {
      return sparkUnits('tool_stream')
    },
    mode: '手动',
    get hint() {
      return '跟随星轨收集金币 ' + rule('manual_stream') + ' 秒'
    },
  },
  shield: {
    name: '备用护盾',
    icon: 'shield',
    get price() {
      return sparkUnits('tool_shield')
    },
    mode: '手动',
    hint: '补充一层护盾',
  },
} as const
export type Supply = keyof typeof supplies
export const supplyIds = Object.keys(supplies) as Supply[]
export const manual = (id: Supply) => supplies[id].mode === '手动'
export const kitValue = (kit: Supply[]) => kit.reduce((n, id) => n + supplies[id].price, 0)
export type KitChange = { kind: 'supply'; id: Supply; action: 'buy' | 'pack' | 'unpack' }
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
    if (packed.length < capacity() && !packed.includes(id)) packed.push(id)
    return
  }
  if (action !== 'pack' || !stock[id]) return '请先购买'
  if (packed.includes(id)) return '已携带'
  if (packed.length >= capacity()) return '最多携带 ' + capacity() + ' 件'
  packed.push(id)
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
  if (gearValue(p) < gateValue(track)) return '装备价值不足'
}
export function spendKit(p: Profile) {
  const packed = p.kit.packed
  for (const id of packed) p.kit.stock[id] = p.kit.stock[id]! - 1
  p.kit.packed = []
  return packed
}
export function enhance(perks: Perks, kit: Supply[]) {
  const p = { ...perks }
  if (kit.includes('radar')) p.loot = (p.loot ?? 0) + rule('radar')
  if (kit.includes('core')) p.charge = Math.min(100, (p.charge ?? 0) + rule('core'))
  if (kit.includes('lens')) p.aim = (p.aim ?? 0) + rule('lens')
  if (kit.includes('wing')) p.miles = (p.miles ?? 0) + rule('wing')
  return p
}
