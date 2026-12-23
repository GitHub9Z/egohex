import { sparkUnits, currentBalance } from '@/lib/miniBalance'
import {
  appraisal,
  RELICS,
  SHELF_SIZE,
  vaultYield,
  type TreasureId,
  type Vault,
  type VaultAction,
} from './treasures'

export type Exhibit = VaultAction | { action: 'best' } | { action: 'expand'; quote: number }
export const capacity = (v: Vault) => v.slots ?? SHELF_SIZE
export function slotCost(v: Vault) {
  const n = capacity(v) - (v.initialSlots ?? SHELF_SIZE)
  return sparkUnits('slotBase') + sparkUnits('slotStep') * n + sparkUnits('slotCurve') * n * n
}
export const displayed = (v: Vault, id: TreasureId) => v.shelf.reduce((n, k) => n + Number(k === id), 0)
// Each copy is a real item. Fill highest tier first, then highest daily yield.
let sortAt: ReturnType<typeof currentBalance> | undefined
let order: TreasureId[] = []
export function exhibitOrder() {
  if (sortAt === currentBalance()) return order
  sortAt = currentBalance()
  order = [...RELICS].sort((a, b) => {
    const x = appraisal(a),
      y = appraisal(b),
      tiers = '绿蓝紫金红'
    return tiers.indexOf(y.tier) - tiers.indexOf(x.tier) || y.daily - x.daily || y.price - x.price
  })
  return order
}
export function exhibit(p: { vault: Vault; units: number }, command: Exhibit, now: number) {
  const v = p.vault
  if (!command || now < v.at) return '请刷新展柜'
  const { accrued, units } = vaultYield(v, now, true)
  const next = { ...v, version: v.version + 1, at: now, accrued }
  let credit = 0
  switch (command.action) {
    case 'claim':
      if (!units) return '暂无收益'
      next.accrued -= units * 86400000
      credit = units
      break
    case 'expand': {
      const price = slotCost(v)
      if (!Number.isSafeInteger(price) || price !== command.quote) return '展位价格已变化'
      if (p.units < price) return '火花不足'
      next.slots = capacity(v) + 1
      credit = -price
      break
    }
    case 'best': {
      const best: TreasureId[] = []
      for (const id of exhibitOrder()) {
        const n = Math.min(v.stock[id] ?? 0, capacity(v) - best.length)
        for (let i = 0; i < n; i++) best.push(id)
        if (best.length === capacity(v)) break
      }
      if (!best.length) return '还没有宝物'
      next.shelf = best
      break
    }
    case 'display':
    case 'remove':
    case 'sell': {
      const { id } = command
      if (!RELICS.includes(id) || !v.stock[id]) return '未拥有这件宝物'
      const on = displayed(v, id)
      if (command.action === 'display') {
        if (on >= v.stock[id]) return '已全部展出'
        if (v.shelf.length >= capacity(v)) return '展位已满'
        next.shelf = [...v.shelf, id]
      } else if (command.action === 'remove') {
        if (!on) return '未展出'
        next.shelf = v.shelf.slice()
        next.shelf.splice(next.shelf.indexOf(id), 1)
      } else {
        if (on >= v.stock[id]) return '请先取下展品'
        next.stock = { ...v.stock, [id]: v.stock[id] - 1 }
        credit = appraisal(id).price
      }
      break
    }
    default:
      return '无效操作'
  }
  if (!Number.isSafeInteger(p.units + credit)) return '余额异常'
  p.units += credit
  p.vault = next
}
