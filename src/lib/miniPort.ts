import { scaledIncome, rule, sparkUnits, baseline } from '@/lib/miniBalance'
// Original plots keep their persisted IDs, prices and locations across route expansions.
export const stations = [
  { name: '星灯塔', color: '#55f6e1' },
  { name: '云帆港', color: '#fea2de' },
  { name: '日冕城', color: '#ffd457' },
] as const
const original = [20, 42, 68, 105, 150, 205, 275, 365, 480]
export const maxLevel = 10
export const yieldUnits = Array.from({ length: maxLevel }, (_, i) =>
  Math.floor((Math.round(baseline['pass' + (i + 1)] * 10000) * baseline.incomePct) / 100),
)
export const visitorReward = (level: number) => scaledIncome(sparkUnits('pass' + level))
export const buildCost = (level: number) => (level ? sparkUnits('cost' + level) : 0)
export const lotLimit = 4 // Maximum supported by the storage format. Purchases use the live limit.
export type Estate = { id: number; level: number; claimed: number; lease?: string }
export type Landmark = {
  id: number
  level: number
  owner: string
  name?: string
  avatarUrl?: string
  lease?: string
}
export type Traffic = { visits: number; units: number; week: number }
export type PortView = { buildings: Landmark[]; stats: Record<number, Traffic> }
export type LandChange =
  | { kind: 'build'; id: number; level: number; target: number; quote: number }
  | { kind: 'sellLand'; id: number; level: number; quote: number }
const routes = 4
const legacyCount = original.length * routes
const anchors = new Map<number, number>(original.map((meters, i) => [Math.round(meters / 20), i]))
// Use the nearest grid slot for each existing building so they never move or overlap.
const slots: number[] = []
const bySlot: number[] = []
let extra = 0
const LAND_END_DISTANCE = 5000
export const positions = Array.from({ length: 501 }, (_, index): readonly [number, number] => {
  const old = anchors.get(index)
  const slot = old ?? original.length + extra++
  slots[index] = slot
  bySlot[slot] = index
  const m = old === undefined ? index * 20 : original[old]
  return [m, basePrice(m)]
})
function basePrice(m: number) {
  if (!m) return rule('land0')
  if (m >= LAND_END_DISTANCE) return rule('land10')
  const index = original.findIndex((v) => v >= m)
  if (index >= 0 && original[index] === m) return rule('land' + (index + 1))
  const next = index < 0 ? original.length : index
  const lo = original[next - 1],
    hi = index < 0 ? LAND_END_DISTANCE : original[next]
  const a = rule('land' + next),
    b = rule('land' + (next + 1))
  return Math.round(a * Math.pow(b / a, (m - lo) / (hi - lo)) * 100) / 100
}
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
  return lots
    .map(({ id, level }) => ({ id, level }))
    .sort((a, b) => b.level - a.level || a.id - b.id)
    .slice(0, 2)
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
  if (choice === undefined || !validName(choice)) return pilot === '本机' ? '本机玩家' : '未授权玩家'
  const n = choice
  return prefixes[Math.floor(n / mascots.length)] + mascots[n % mascots.length]
}

// Completed Beijing days only. Zero-traffic days count, today never changes a displayed quote.
export const landFactor = (week = 0) =>
  1 + ((rule('premium') / 100) * week) / (week + rule('days') * rule('halfTraffic'))
export function landValue(id: number, week = 0) {
  return Math.round(basePrice(position(id)[0]) * 100 * landFactor(week)) * 100
}
export function buildUnits(id: number, level: number, target: number, week = 0) {
  return (level ? 0 : landValue(id, week)) + buildCost(target) - buildCost(level)
}
export function resale(lot: Estate, stats?: Traffic) {
  const land = Math.floor((landValue(lot.id, stats?.week) * Math.round(rule('landSale') * 100)) / 10000)
  const building = Math.floor((buildCost(lot.level) * Math.round(rule('buildingSale') * 100)) / 10000)
  const unclaimed = Math.max(0, (stats?.units ?? 0) - Math.max(0, lot.claimed))
  return { land, building, unclaimed, total: land + building + unclaimed }
}
export function landRestriction(lots: Estate[], id: number, limited = true) {
  if (!limited) return
  if (lots.filter((l) => trackOf(l.id) === trackOf(id)).length >= rule('perTrack'))
    return '每条航线限持 ' + rule('perTrack') + ' 块'
  if (lots.length >= rule('hold')) return '每人限持 ' + rule('hold') + ' 块'
}
export function transactLand(
  p: { lots: Estate[]; units: number },
  change: LandChange,
  stats?: Traffic,
  lease?: string,
  limited = true,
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
  if (!Number.isInteger(target) || target <= level || target > rule('maxLevel')) return '无效建筑等级'
  const limit = !lot && landRestriction(p.lots, id, limited)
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
export function restoreLots(value?: Estate[], limited = true) {
  const lots: Estate[] = []
  if (Array.isArray(value))
    for (const lot of value) {
      if (
        !lot ||
        !validPlot(lot.id) ||
        !Number.isInteger(lot.level) ||
        lot.level < 1 ||
        lot.level > maxLevel ||
        landRestriction(lots, lot.id, limited)
      )
        continue
      lots.push({
        id: lot.id,
        level: lot.level,
        claimed: Number.isFinite(lot.claimed) ? lot.claimed : 0,
      })
    }
  return lots
}
export function pending(lots: Estate[], stats: PortView['stats']) {
  return lots.reduce((sum, lot) => sum + Math.max(0, (stats[lot.id]?.units ?? 0) - lot.claimed), 0)
}
// Offline ports have no visitor graph: each owned port pays one fixed daily
// amount based only on its level. Negative `claimed` stores the last Beijing
// day claimed so online unit counters can never be mistaken for a day number.
export const offlineYield = (level: number) =>
  visitorReward(Math.max(1, Math.min(maxLevel, Math.round(level))))
export const offlineDay = (now: number) => Math.floor((now + 8 * 3600000) / 86400000)
export function offlinePending(lots: Estate[], track: number, now: number) {
  const today = offlineDay(now)
  return lots
    .filter((lot) => trackOf(lot.id) === track)
    .reduce((sum, lot) => {
      const last = lot.claimed < 0 ? -lot.claimed - 1 : today
      return sum + Math.max(0, today - last) * offlineYield(lot.level)
    }, 0)
}
export function collectOffline(lots: Estate[], track: number, now: number) {
  const amount = offlinePending(lots, track, now)
  const today = offlineDay(now)
  for (const lot of lots) if (trackOf(lot.id) === track) lot.claimed = -today - 1
  return amount
}
