import { scaledIncome, rule, sparkUnits } from '@/lib/miniBalance'
// Prices and daily yield are integer ten-thousandths of a spark.
export const TREASURE_TIERS = {
  绿: { color: '#44f594', price: 800, daily: 200 },
  蓝: { color: '#4abaff', price: 1800, daily: 500 },
  紫: { color: '#cf80ff', price: 4500, daily: 1200 },
  金: { color: '#ffcf32', price: 15000, daily: 2600 },
  红: { color: '#ff4759', price: 100000, daily: 4000 },
} as const
const originals = {
  leaf: { name: '风向羽', tier: '绿' },
  bottle: { name: '云汽水', tier: '绿' },
  cog: { name: '黄铜齿轮', tier: '绿' },
  compass: { name: '逆流罗盘', tier: '蓝' },
  crystal: { name: '极光晶簇', tier: '蓝' },
  bell: { name: '引龙铃', tier: '蓝' },
  hourglass: { name: '星砂漏斗', tier: '紫' },
  egg: { name: '月蚀龙蛋', tier: '紫' },
  wing: { name: '天使之翼', tier: '紫' },
  crown: { name: '太阳王冠', tier: '金' },
  phoenix: { name: '不死鸟', tier: '金' },
  planet: { name: '微型星环', tier: '金' },
  heart: { name: '龙心石', tier: '红' },
  sword: { name: '赤焰圣剑', tier: '红' },
  eye: { name: '绯月之眼', tier: '红' },
} as const
export const TREASURES = {
  ...originals,
  acorn: { name: '浮空橡果', tier: '绿' },
  kite: { name: '纸鸢', tier: '绿' },
  sprig: { name: '翡翠幼苗', tier: '绿' },
  anchor: { name: '潮汐锚', tier: '蓝' },
  pearl: { name: '星海蚌珠', tier: '蓝' },
  ice: { name: '永冻雪花', tier: '蓝' },
  moon: { name: '弦月钩', tier: '紫' },
  mask: { name: '幻影面具', tier: '紫' },
  potion: { name: '夜雾灵药', tier: '紫' },
  harp: { name: '晨曦竖琴', tier: '金' },
  chalice: { name: '曜金圣杯', tier: '金' },
  key: { name: '天门之钥', tier: '金' },
  ember: { name: '焚星火种', tier: '红' },
  trident: { name: '熔岩三叉戟', tier: '红' },
  rose: { name: '红莲蔷薇', tier: '红' },
  // Worn gear found in bubbles. Shelved or sold like any relic, never worn.
  crest1: { name: '旧飞行盔', tier: '绿' },
  mail1: { name: '帆布马甲', tier: '绿' },
  sack1: { name: '帆布背囊', tier: '绿' },
  crest2: { name: '巡逻头盔', tier: '蓝' },
  mail2: { name: '巡逻护甲', tier: '蓝' },
  sack2: { name: '巡逻背囊', tier: '蓝' },
  crest3: { name: '星纹战盔', tier: '紫' },
  mail3: { name: '星纹战甲', tier: '紫' },
  sack3: { name: '星纹行囊', tier: '紫' },
  crest4: { name: '鎏金龙盔', tier: '金' },
  mail4: { name: '鎏金鳞甲', tier: '金' },
  sack4: { name: '鎏金宝囊', tier: '金' },
  crest5: { name: '炽焰神盔', tier: '红' },
  mail5: { name: '炽焰神甲', tier: '红' },
  sack5: { name: '炽焰神囊', tier: '红' },
} as const
export type TreasureId = keyof typeof TREASURES
// Keep previously issued web flights on their original loot table.
export const TREASURE_IDS = Object.keys(originals) as TreasureId[]
export const RELICS = Object.keys(TREASURES) as TreasureId[]
export const GEAR_RELICS = RELICS.filter((id) => /^(crest|mail|sack)\d$/.test(id))
// Flights from 1.8 clients replay with the thirty relics they were issued with.
export const CLASSIC_RELICS = RELICS.filter((id) => !GEAR_RELICS.includes(id))
export function appraisal(id: TreasureId) {
  const price = scaledIncome(sparkUnits('price_' + id)),
    daily = scaledIncome(sparkUnits('daily_' + id))
  return { ...treasure(id), price, daily }
}
export const cargoValue = (bag: TreasureId[]) =>
  bag.reduce((sum, id) => sum + scaledIncome(sparkUnits('price_' + id)), 0)

export function treasure(id: TreasureId) {
  const item = TREASURES[id]
  return { ...item, ...TREASURE_TIERS[item.tier] }
}
export const SHELF_SIZE = 3
export const YIELD_CAP = 10000
const DAY_MS = 86400000
export type Vault = {
  version: number
  stock: Partial<Record<TreasureId, number>>
  shelf: TreasureId[]
  slots?: number
  initialSlots?: number
  at: number
  accrued: number
}
export const emptyVault = (): Vault => ({ version: 0, stock: {}, shelf: [], at: 0, accrued: 0 })
export type VaultAction = { action: 'display' | 'remove' | 'sell'; id: TreasureId } | { action: 'claim' }
export type VaultView = { vault: Vault; now: number }
export function deposit(vault: Vault, items: TreasureId[]): Vault {
  const stock = { ...vault.stock }
  for (const id of items) stock[id] = (stock[id] ?? 0) + 1
  return { ...vault, version: vault.version + 1, stock }
}

// Preserve fractional unit-milliseconds on every change. Only displayed items accrue.
export function vaultYield(vault: Vault, now: number, mini = false) {
  const daily = vault.shelf.reduce(
    (sum, id) => sum + (mini ? scaledIncome(sparkUnits('daily_' + id)) : treasure(id).daily),
    0,
  )
  const cap = mini ? Math.max(sparkUnits('yieldCap'), Math.round(daily * rule('yieldDays'))) : YIELD_CAP
  // Downsizing the display must not destroy unclaimed income earned before the change.
  const ceiling = mini ? Math.max(cap * DAY_MS, vault.accrued) : cap * DAY_MS
  const accrued = Math.min(ceiling, vault.accrued + Math.max(0, now - vault.at) * daily)
  return { daily, accrued, units: Math.floor(accrued / DAY_MS) }
}

export function updateVault(vault: Vault, command: VaultAction, now: number) {
  const { accrued, units } = vaultYield(vault, now)
  const next = { ...vault, version: vault.version + 1, accrued, at: now }
  if (now < vault.at) return { error: '时间已更新，请刷新' } as const
  if (command.action === 'claim') {
    if (!units) return { error: '还没有可领的利息' } as const
    next.accrued -= units * DAY_MS
    return { vault: next, units, title: '展示柜利息' }
  }
  const id = command.id
  if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(TREASURES, id) || !vault.stock[id])
    return { error: '未拥有这件宝物' } as const
  const displayed = vault.shelf.includes(id)
  switch (command.action) {
    case 'display':
      if (displayed) return { error: '这件宝物已在展示' } as const
      if (vault.shelf.length >= SHELF_SIZE) return { error: '展位已满，先取下一件宝物' } as const
      next.shelf = [...vault.shelf, id]
      break
    case 'remove':
      if (!displayed) return { error: '这件宝物不在展示柜中' } as const
      next.shelf = vault.shelf.filter((key) => key !== id)
      break
    case 'sell': {
      if (displayed && vault.stock[id] === 1) return { error: '请先取下展示中的宝物' } as const
      next.stock = { ...vault.stock, [id]: vault.stock[id] - 1 }
      const item = treasure(id)
      return { vault: next, units: item.price, title: '出售 · ' + item.name }
    }
    default:
      return { error: '无效的宝物操作' } as const
  }
  return { vault: next, units: 0, title: '' }
}
