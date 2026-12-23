import type { Perks } from './miniPerks'
import type { Profile } from './miniGame'
import { albumSet, owned, tradeRates } from './miniAlbum'

export const capacity = 6
export const supplies = {
  boost: { name: '弹射引擎', icon: 'engine', price: 1800, mode: '起飞', hint: '开局冲刺 3 秒' },
  armor: { name: '护盾舱', icon: 'armor', price: 2800, mode: '起飞', hint: '抵消一次碰撞' },
  radar: { name: '探宝雷达', icon: 'bubble', price: 1600, mode: '被动', hint: '宝物拾取范围 +12px' },
  core: { name: '龙能核心', icon: 'dragon', price: 2400, mode: '被动', hint: '初始龙能 +30%' },
  lens: { name: '聚焦镜', icon: 'rune', price: 2000, mode: '被动', hint: '符文准心 +3px' },
  wing: { name: '远航翼', icon: 'flag', price: 3000, mode: '被动', hint: '里程收益及进度 +20%' },
  rush: { name: '破障冲刺', icon: 'rush', price: 3200, mode: '手动', hint: '无敌冲刺 3 秒' },
  magnet: { name: '强力磁场', icon: 'magnet', price: 1600, mode: '手动', hint: '吸引金币和宝物 6 秒' },
  double: { name: '双倍金币', icon: 'double', price: 2000, mode: '手动', hint: '金币拾取翻倍 6 秒' },
  slow: { name: '时空缓流', icon: 'slow', price: 1800, mode: '手动', hint: '减缓飞行速度 5 秒' },
  stream: { name: '星屑航道', icon: 'stream', price: 2200, mode: '手动', hint: '跟随星轨收集金币 6 秒' },
  shield: { name: '备用护盾', icon: 'shield', price: 3500, mode: '手动', hint: '补充一层护盾' },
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
    if (packed.length < capacity && !packed.includes(id)) packed.push(id)
    return
  }
  if (action !== 'pack' || !stock[id]) return '请先购买'
  if (packed.includes(id)) return '已携带'
  if (packed.length >= capacity) return '最多携带 6 件'
  packed.push(id)
}
export const gateValues = [0, 15000, 50000, 130000]
export const rewards = [1, 1.5, 2.25, 3.5]
export function gearValue(p: Profile) {
  const { album } = p
  const suit = album.worn && owned(album, album.worn) ? tradeRates[albumSet(album.worn).tier].buy * 10000 : 0
  return suit + kitValue(p.kit.packed)
}
export const emptyKit = () => ({ stock: {} as Partial<Record<Supply, number>>, packed: [] as Supply[] })
export function canLaunch(p: Profile, track: number) {
  const { stock, packed } = p.kit
  if (!Number.isInteger(track) || track < 0 || track >= gateValues.length) return '无效航线'
  if (
    packed.length > capacity ||
    new Set(packed).size !== packed.length ||
    !packed.every((id) => supplyIds.includes(id) && Number.isSafeInteger(stock[id]) && stock[id]! > 0)
  )
    return '道具库存异常'
  if (gearValue(p) < gateValues[track]) return '装备价值不足'
}
export function spendKit(p: Profile) {
  const packed = p.kit.packed
  for (const id of packed) p.kit.stock[id] = p.kit.stock[id]! - 1
  p.kit.packed = []
  return packed
}
export function enhance(perks: Perks, kit: Supply[]) {
  const p = { ...perks }
  if (kit.includes('radar')) p.loot = (p.loot ?? 0) + 12
  if (kit.includes('core')) p.charge = (p.charge ?? 0) + 30
  if (kit.includes('lens')) p.aim = (p.aim ?? 0) + 3
  if (kit.includes('wing')) p.miles = (p.miles ?? 0) + 20
  return p
}
