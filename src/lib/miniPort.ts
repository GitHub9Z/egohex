// Original plots keep their persisted IDs, prices and locations across route expansions.
export const stations = [
  { name: '星灯塔', color: '#55f6e1' },
  { name: '云帆港', color: '#fea2de' },
  { name: '日冕城', color: '#ffd457' },
] as const
const original = [
  [20, 99999999],
  [42, 9999999],
  [68, 1299],
  [105, 299],
  [150, 99],
  [205, 45],
  [275, 22],
  [365, 12],
  [480, 6],
] as const
export const yieldUnits = [200, 500, 1000, 1300, 1600, 1900, 2200, 2500, 2800, 3200] as const
// Total construction cost by level, net of the land price. Buying directly
// and upgrading in any number of steps cost the same amount.
export const constructionCost = [0, 0, 5, 12, 24, 42, 68, 104, 152, 216, 300] as const
export const maxLevel = yieldUnits.length
export const lotLimit = 2
export type Estate = { id: number; level: number; claimed: number; lease?: string }
export type Landmark = { id: number; level: number; owner: string; name?: string; lease?: string }
export type Traffic = { visits: number; units: number; week: number }
export type PortView = { buildings: Landmark[]; stats: Record<number, Traffic> }
export type LandChange =
  | { kind: 'build'; id: number; level: number; target: number; quote: number }
  | { kind: 'sellLand'; id: number; level: number; quote: number }
const routes = 4
const legacyCount = original.length * routes
const anchors = new Map<number, number>(original.map(([meters], i) => [Math.round(meters / 20), i]))
// Use the nearest grid slot for each existing building so they never move or overlap.
const slots: number[] = []
const bySlot: number[] = []
let extra = 0
export const positions = Array.from({ length: 501 }, (_, index): readonly [number, number] => {
  const old = anchors.get(index)
  const slot = old ?? original.length + extra++
  slots[index] = slot
  bySlot[slot] = index
  if (old !== undefined) return original[old]
  const m = index * 20
  if (!m) return [0, 199999999]
  const next = original.findIndex(([distance]) => distance > m)
  const [lo, a] = next < 0 ? original[original.length - 1] : original[next - 1]
  const [hi, b] = next < 0 ? [10000, 0.6] : original[next]
  return [m, Math.round(a * Math.pow(b / a, (m - lo) / (hi - lo)) * 100) / 100]
})
const expansion = positions.length - original.length
export function plotId(track: number, index: number) {
  const slot = slots[index]
  return slot < original.length
    ? track * original.length + slot
    : legacyCount + track * expansion + slot - original.length
}
export const trackOf = (id: number) =>
  id < legacyCount ? Math.floor(id / original.length) : Math.floor((id - legacyCount) / expansion)
export const plotIndex = (id: number) =>
  bySlot[id < legacyCount ? id % original.length : original.length + ((id - legacyCount) % expansion)]
export const position = (id: number) => positions[plotIndex(id)]
export const validPlot = (id: number) => Number.isInteger(id) && id >= 0 && id < positions.length * routes
export const stationKind = (id: number) => id % stations.length
export const byDistance = (a: { id: number }, b: { id: number }) => plotIndex(a.id) - plotIndex(b.id)
export const plotPages = Math.ceil(positions.length / 3)
export const pageOf = (id: number) => Math.floor(plotIndex(id) / 3)
export type StationStyle = Pick<Estate, 'id' | 'level'>
export function stationStyles(lots: Estate[] = []): StationStyle[] {
  return lots.map(({ id, level }) => ({ id, level })).sort((a, b) => b.level - a.level || a.id - b.id)
}

// Public game callsigns need no access to WeChat nicknames or free-form text.
export const prefixes =
  '极光 星海 逆风 月光 流星 烈焰 暮光 云端 霜月 晨曦 晴空 海盐 闪电 雾岛 银河 霓虹'.split(' ')
export const mascots =
  '飞狐 云鲸 海獭 小熊 幼龙 雪豹 夜枭 鲸鲨 狸猫 白鹿 星雀 飞鱼 小虎 黑猫 企鹅 红隼'.split(' ')
export const nameCount = prefixes.length * mascots.length
export const validName = (n: number) => Number.isInteger(n) && n >= 0 && n < nameCount
export const defaultName = (pilot: string) => (parseInt(pilot.slice(-4), 16) || 0) % nameCount
export function pilotName(pilot: string, choice?: number) {
  if (pilot === '本机' && choice === undefined) return '本机玩家'
  const n = choice !== undefined && validName(choice) ? choice : defaultName(pilot)
  return prefixes[Math.floor(n / mascots.length)] + mascots[n % mascots.length]
}

// Seven completed Beijing days. Zero-traffic days count, today never changes a displayed quote.
// Premium rises smoothly from 0 to below 150%, with half the premium at 50 daily visitors.
export const landFactor = (week = 0) => 1 + (1.5 * week) / (week + 350)
export function landValue(id: number, week = 0) {
  return Math.round(position(id)[1] * 100 * landFactor(week)) * 100
}
export function buildUnits(id: number, level: number, target: number, week = 0) {
  return (level ? 0 : landValue(id, week)) + (constructionCost[target] - constructionCost[level]) * 10000
}
export function resale(lot: Estate, stats?: Traffic) {
  const land = Math.floor(landValue(lot.id, stats?.week) * 0.75)
  const building = constructionCost[lot.level] * 5000
  const unclaimed = Math.max(0, (stats?.units ?? 0) - lot.claimed)
  return { land, building, unclaimed, total: land + building + unclaimed }
}
export function landRestriction(lots: Estate[], id: number) {
  if (lots.some((l) => trackOf(l.id) === trackOf(id))) return '每条航线限持 1 块'
  if (lots.length >= lotLimit) return '每人限持 ' + lotLimit + ' 块'
}
export function transactLand(
  p: { lots: Estate[]; units: number },
  change: LandChange,
  stats?: Traffic,
  lease?: string,
) {
  const { id, level, quote } = change
  if (!validPlot(id) || !Number.isInteger(level)) return '无效地块'
  const lot = p.lots.find((l) => l.id === id)
  if ((lot?.level ?? 0) !== level) return '建筑信息已变化'
  if (change.kind === 'sellLand') {
    if (!lot) return '未持有该地块'
    const sale = resale(lot, stats)
    if (quote !== sale.total) return '估价或奖励已变化，请刷新'
    p.units += sale.total
    p.lots = p.lots.filter((l) => l.id !== id)
    return
  }
  const { target } = change
  if (!Number.isInteger(target) || target <= level || target > maxLevel) return '无效建筑等级'
  const limit = !lot && landRestriction(p.lots, id)
  if (limit) return limit
  const units = buildUnits(id, level, target, stats?.week)
  if (quote !== units) return '地价已变化，请刷新'
  if (p.units < units) return '火花不足'
  p.units -= units
  if (lot) lot.level = target
  else p.lots.push({ id, level: target, claimed: 0, ...(lease ? { lease } : {}) })
}
export const localLots = (lots: Estate[], track: number, owner: string, choice?: number) =>
  lots
    .filter((l) => trackOf(l.id) === track)
    .map(({ id, level, lease }) => ({
      id,
      level,
      owner,
      name: pilotName(owner, choice),
      ...(lease ? { lease } : {}),
    }))
export function restoreLots(value?: Estate[]) {
  const lots: Estate[] = []
  if (Array.isArray(value))
    for (const lot of value) {
      if (
        !lot ||
        !validPlot(lot.id) ||
        !Number.isInteger(lot.level) ||
        lot.level < 1 ||
        lot.level > maxLevel ||
        landRestriction(lots, lot.id)
      )
        continue
      lots.push({ id: lot.id, level: lot.level, claimed: 0 })
    }
  return lots
}
export function pending(lots: Estate[], stats: PortView['stats']) {
  return lots.reduce((sum, lot) => sum + Math.max(0, (stats[lot.id]?.units ?? 0) - lot.claimed), 0)
}
