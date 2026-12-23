import { capacity as maxKit, gateValue, gearValue, supplies, supplyIds } from '@/lib/miniKit'
import { capacity, displayed, slotCost, exhibitOrder } from '@/lib/miniVault'
import { appraisal, vaultYield } from '@/lib/treasures'
import type { Game } from './game'
import { blue, cyan, gold, ink, lavender, night, paper, type Paint } from './paint'
import { sparks } from './profile'

function rating(g: Game) {
  const value = gearValue(g.profile),
    gate = gateValue(g.track)
  return { ready: value >= gate, label: '装备 ' + sparks(value) + (gate ? ' / ' + sparks(gate) : '') }
}

export function hangar(p: Paint, g: Game, x: number, w: number, b: number) {
  const { packed } = g.profile.kit,
    { ready, label } = rating(g)
  const limit = maxKit(),
    span = (w - 24) / limit
  p.text(label, x + 14, 201, 13, ready ? cyan : gold, 'left', w - 118)
  p.text('道具商店', x + w - 29, 201, 13, paper, 'right')
  p.icon('next', x + w - 18, 200, 14)
  p.zone(x + 8, 186, w - 16, 30, () => g.show('supplies'))
  for (let i = 0; i < limit; i++) {
    const id = packed[i],
      at = x + 12 + span * i
    p.box(at + 2, 218, span - 4, 34, ink)
    if (id) p.icon(supplies[id].icon, at + span / 2, 235, 32)
    else p.text('+', at + span / 2, 236, 19, lavender)
    p.zone(at, 216, span, 40, () => {
      if (id) g.supply = id
      g.show('supplies')
    })
  }
  p.button(
    x + 15,
    b - 72,
    w - 30,
    48,
    ready ? { icon: 'play', text: '起飞' } : { icon: 'lock', text: '装备不足 · 去备战' },
    () => (ready ? g.start() : g.show('supplies')),
    ready ? gold : blue,
    ready ? 24 : 16,
  )
  if (packed.length) p.text('消耗 ' + packed.length + ' 件道具', x + w / 2, b - 12, 11, lavender)
}

function layout(p: Paint) {
  const { width, left, right } = p.port
  const w = Math.min(width - left - right - 34, 692)
  const l = (width + left - right - w) / 2
  const detail = Math.min(248, Math.max(189, w * 0.38))
  return { l, w, r: l + w, a: w - detail - 11, d: detail }
}
export function outfitter(p: Paint, g: Game) {
  const { l, r, a, d } = layout(p),
    x = r - d,
    c = x + d / 2
  const { stock, packed } = g.profile.kit,
    { label, ready } = rating(g)
  const limit = maxKit(),
    current = supplies[g.supply],
    n = stock[g.supply] ?? 0,
    active = packed.includes(g.supply)
  p.panel(l, 60, a, 269)
  p.text('已带 ' + packed.length + ' / ' + limit, l + 14, 81, 14, cyan, 'left')
  p.text(label, l + a - 13, 81, 14, ready ? paper : gold, 'right', a - 110)
  const col = (a - 16) / 4
  supplyIds.forEach((id, i) => {
    const item = supplies[id],
      u = l + 8 + col * (i % 4),
      v = 99 + Math.floor(i / 4) * 75,
      has = packed.includes(id)
    p.box(u + 2, v, col - 4, 69, id === g.supply ? gold : has ? cyan : blue)
    p.box(u + 4, v + 2, col - 8, 65, has ? '#13455e' : ink)
    p.icon(item.icon, u + col / 2, v + 25, 36)
    p.text(item.name, u + col / 2, v + 52, 13, id === g.supply ? gold : paper, 'center', col - 12)
    if (has) p.icon('check', u + 11, v + 11, 18)
    if (stock[id]) p.text('×' + stock[id], u + col - 7, v + 11, 11, cyan, 'right', col / 2 - 6)
    p.zone(u, v, col, 70, () => {
      g.supply = id
    })
  })
  p.panel(x, 60, d, 269)
  p.text(current.mode, c, 83, 13, cyan)
  p.title(current.name, c, 109, 22, gold, d - 20)
  p.text(current.hint, c, 137, 14, paper, 'center', d - 14)
  p.text('库存 ' + n + '  ·  起飞消耗 1 件', c, 162, 12, lavender)
  p.button(
    x + 13,
    181,
    d - 26,
    38,
    { icon: 'spark', text: '购买  ' + sparks(current.price) },
    () => g.changeKit('buy'),
    gold,
    16,
  )
  if (active || n)
    p.button(
      x + 13,
      230,
      d - 26,
      35,
      active ? '卸下' : '携带',
      () => g.changeKit(active ? 'unpack' : 'pack'),
      active ? blue : cyan,
    )
  else p.text(packed.length === limit ? '已满 · 购买后入库' : '购买后自动携带', c, 248, 13, lavender)
  p.button(x + 13, 278, d - 26, 35, { icon: 'shirt', text: '更换套装' }, () => g.show('album'))
}

export function cabinet(p: Paint, g: Game) {
  const { l, w, r, a, d } = layout(p),
    x = r - d,
    c = x + d / 2,
    v = g.profile.vault
  const { daily, units } = vaultYield(v, g.now, true)
  const slots = capacity(v),
    quote = slotCost(v)
  const RELICS = exhibitOrder(),
    id = RELICS[g.relic],
    item = appraisal(id),
    owned = v.stock[id] ?? 0,
    on = displayed(v, id)
  p.panel(l, 59, w, 65)
  const available = w - 202,
    count = Math.max(3, Math.floor((available - 68) / 39))
  const pages = Math.ceil(slots / count)
  const page = Math.min(g.shelfPage, pages - 1)
  const step = (available - 68) / count
  const origin = l + 39 + ((count - Math.min(slots, count)) * step) / 2
  if (pages > 1) {
    p.button(l + 9, 75, 26, 31, { icon: 'back' }, () => {
      g.shelfPage = (page + pages - 1) % pages
    })
    p.button(l + available - 26, 75, 26, 31, { icon: 'next' }, () => {
      g.shelfPage = (page + 1) % pages
    })
  }
  for (let i = 0; i < count && i + page * count < slots; i++) {
    const index = page * count + i,
      k = v.shelf[index],
      u = origin + (i + 0.5) * step
    p.box(u - step / 2 + 1, 70, step - 2, 43, ink)
    if (k) {
      p.relic(k, u, 91, 1.8)
      p.fill(u - step / 2 + 5, 109, step - 10, 2, appraisal(k).color)
      p.zone(u - step / 2, 66, step, 51, () => {
        g.relic = RELICS.indexOf(k)
      })
    } else p.text(String(index + 1), u, 92, 13, lavender)
  }
  p.text('日收益  ' + sparks(daily), r - 143, 80, 13, cyan, 'center', 99)
  p.text('展位  ' + v.shelf.length + '/' + slots, r - 143, 102, 12, lavender, 'center', 99)
  p.button(r - 90, 66, 80, 31, '领取', () => g.updateVault({ action: 'claim' }), units ? gold : blue)
  p.text(sparks(units), r - 50, 112, 12, gold, 'center', 77)
  p.panel(l, 136, a, 195)
  const col = (a - 12) / 6
  RELICS.forEach((k, i) => {
    const u = l + 6 + col * (i % 6),
      y = 142 + 37 * Math.floor(i / 6),
      n = v.stock[k] ?? 0,
      tint = appraisal(k).color
    p.box(u + 1, y, col - 2, 34, id === k ? paper : ink, 3)
    if (id === k) p.box(u + 3, y + 2, col - 6, 30, blue, 2)
    p.ctx.globalAlpha = n ? 1 : 0.34
    p.relic(k, u + col * 0.41, y + 17, 1.62)
    p.fill(u + 6, y + 29, col - 12, 2, tint)
    p.ctx.globalAlpha = 1
    if (n) p.text('×' + n, u + col - 6, y + 10, 11, paper, 'right', col * 0.36)
    p.zone(u, y, col, 36, () => {
      g.relic = i
    })
  })
  p.panel(x, 136, d, 195)
  p.relic(id, x + 33, 170, 2.35)
  p.title(item.name, x + 61, 157, 17, item.color, d - 68, 'left')
  p.text('库存 ' + owned + ' · 展出 ' + on, x + 61, 181, 12, lavender, 'left', d - 68)
  p.text('每日 +' + sparks(item.daily), c, 205, 13, cyan)
  const half = (d - 30) / 2
  p.button(
    x + 11,
    218,
    half,
    29,
    '展出',
    () => g.updateVault({ action: 'display', id }),
    owned > on && v.shelf.length < slots ? cyan : blue,
    13,
  )
  p.button(c + 4, 218, half, 29, '取下', () => g.updateVault({ action: 'remove', id }), blue, 13)
  p.button(
    x + 11,
    255,
    d - 22,
    29,
    '系统回收 +' + sparks(item.price),
    () => {
      if (owned <= on) return g.message(on ? '请先取下展品' : '还未收集')
      g.recycle = id
    },
    owned > on ? gold : blue,
    13,
  )
  // Keep the two collection-wide actions separate from the single item actions.
  p.button(x + 11, 293, half, 28, '一键展出', () => g.updateVault({ action: 'best' }), cyan, 12)
  p.button(
    c + 4,
    293,
    half,
    28,
    '扩容 ' + sparks(quote),
    () => {
      g.expandQuote = quote
    },
    blue,
    12,
  )
  if (g.expandQuote === undefined && !g.recycle) return
  p.hits.length = 0
  const mid = l + w / 2,
    sell = g.recycle,
    price = g.expandQuote
  p.fill(0, 0, p.port.width, 360, '#040822cf')
  p.panel(mid - 143, 92, 286, 173, night, gold)
  p.text(sell ? '回收 ' + appraisal(sell).name + ' ×1' : '增加 1 个展位', mid, 128, 19, paper)
  p.text(
    sell ? '获得 ' + sparks(appraisal(sell).price) + ' 火花' : '消耗 ' + sparks(price!) + ' 火花',
    mid,
    164,
    16,
    gold,
  )
  p.button(mid - 121, 202, 110, 38, '取消', () => {
    g.expandQuote = g.recycle = undefined
  })
  p.button(
    mid + 11,
    202,
    110,
    38,
    sell ? '确认回收' : '确认扩容',
    () => {
      if (g.recycle !== sell || g.expandQuote !== price) return
      g.recycle = undefined
      g.updateVault(sell ? { action: 'sell', id: sell } : { action: 'expand', quote: price! })
    },
    gold,
  )
}
