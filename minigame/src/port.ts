import { TRACKS, PILOT_X } from '@/lib/jetRun'
import { METRE } from '@/lib/jetLoot'
import {
  stations,
  plotId,
  positions,
  position,
  stationKind,
  pending,
  buildUnits,
  landValue,
  landFactor,
  landRestriction,
  resale,
  maxLevel,
  constructionCost,
  lotLimit,
  yieldUnits,
  type Landmark,
} from '@/lib/miniPort'
import { sparks } from '@/lib/miniGame'
import type { Game } from './game'
import { blue, cyan, gold, ink, lavender, night, paper, type Paint } from './paint'
import { landscape } from '@/components/star-beast/landscapes'
import type { CanvasFactory } from '@/components/star-beast/canvas'

// Shared 64-cell sprites for the construction preview and the parallax layer.
export function station(
  c: CanvasRenderingContext2D,
  i: number,
  x: number,
  y: number,
  scale: number,
  t: number,
  level = 1,
) {
  const lit = stations[i].color,
    hull = '#35306a',
    shade = '#1e2050',
    steel = '#8a8bd6'
  c.save()
  c.translate(Math.round(x), Math.round(y))
  c.scale(scale, scale)
  const r = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), w, h)
  }
  const tower = (x: number, h: number, w: number) => {
    r(x, -h, w, h, shade)
    r(x + 1, 1 - h, w - 3, h - 1, hull)
    r(x + 1, 1 - h, 1, h - 1, steel)
    r(x, -h, w, 1, lit)
    for (let k = 4; k < h - 1; k += 4)
      for (let a = 3; a < w - 2; a += 3) r(x + a, k - h, 2, 2, (k + a) % 5 === 0 ? steel : lit)
  }
  if (level >= 2) {
    tower(-27, 21, 8)
    tower(19, 21, 8)
    r(-24, -25, 2, 4, lit)
    r(22, -25, 2, 4, lit)
  }
  if (level >= 3) {
    for (let k = 0; k < 30; k++) {
      const a = (k * Math.PI) / 15 + t / 2400
      r(Math.cos(a) * 33, Math.sin(a) * 16 - 37, 2, 2, k % 2 ? lit : paper)
    }
    for (const x of [-31, 27]) {
      r(x, -44, 4, 22, shade)
      r(x, -44, 2, 18, lit)
      r(x - 1, -46, 6, 3, gold)
    }
  }
  if (level >= 4) {
    for (const side of [-1, 1]) {
      const x = side * 33
      tower(x - 3, 10 + level * 3, 7)
      r(x - 5, -12 - level * 3, 11, 2, level >= 7 ? gold : lit)
      if (level >= 5)
        for (let k = 0; k < 5; k++)
          r(x - 3 + Math.floor(k / 2), -13 - level * 3 - k, 7 - 2 * Math.floor(k / 2), 1, k % 2 ? lit : paper)
      if (level >= 6) {
        r(x, -21 - level * 3, 1, 5, paper)
        r(x + (side < 0 ? -9 : 0), -21 - level * 3, 9, 3, gold)
      }
      if (level >= 7)
        for (let k = 0; k < level - 4; k++) r(x + side * (3 + k * 2), -6 - k * 2, 4, 3, k % 2 ? lit : gold)
      if (level >= 8) {
        const y = -50 + Math.sin(t * 0.004) * 3
        r(x - 4, y, 9, 4, gold)
        r(x - 2, y - 3, 5, 10, lit)
        r(x - 1, y - 2, 3, 6, paper)
      }
    }
  }
  if (level >= 9)
    for (let k = 0; k < 48; k++) {
      const a = (k * Math.PI) / 24 + t * 0.00039
      r(39 * Math.cos(a), -30 + 30 * Math.sin(a), 2, 2, k % 3 ? gold : paper)
    }
  if (level === 10)
    for (let k = 0; k < 16; k++) {
      const a = k * 0.618 + t * 0.00125
      r(Math.sin(k * 9) * 44, -((a % 1) * 60), 2, 3, k % 2 ? gold : paper)
    }
  if (i === 0) {
    for (let k = 0; k < 5; k++) {
      const w = 10 - k
      r(-w, -k * 7 - 7, w * 2, 8, shade)
      r(-w + 1, -k * 7 - 6, w * 2 - 5, 7, k % 2 ? '#f86673' : paper)
      r(-w + 2, -k * 7 - 6, 2, 7, k % 2 ? '#ffb48a' : '#b2ddff')
      r(-1, -k * 7 - 5, 2, 3, shade)
    }
    r(-12, -36, 24, 3, hull)
    r(-10, -37, 20, 1, lit)
    r(-7, -47, 14, 10, shade)
    r(-5, -46, 10, 8, lit)
    r(-1, -56, 2, 10, shade)
    for (let k = 0; k < 5; k++) r(k * 2 - 10, -48 - k, 20 - k * 4, 1, k % 2 ? '#ff9a67' : '#ff6464')
    r(-1, -57, 2, 3, gold)
    const sign = Math.sin(t * 0.0018) > 0 ? 1 : -1
    for (let k = 0; k < 7; k++)
      r(Math.min(0, sign * (32 - k * 4)), -42 - k, 32 - k * 4, 1 + k * 2, '#d1ffff2a')
    r(-2, -45, 4, 6, paper)
    tower(-21, 12, 12)
    tower(9, 17, 10)
  } else if (i === 1) {
    tower(-19, 24, 12)
    tower(7, 18, 12)
    r(-1, -53, 2, 53, shade)
    r(0, -53, 1, 53, paper)
    for (let k = 0; k < 17; k++) {
      r(-3 - k, -49 + 2 * k, k + 2, 2, k < 10 ? paper : '#f1bcea')
      r(2, -42 + 2 * k, Math.min(22, 3 + k), 2, k % 5 === 0 ? paper : lit)
    }
    for (let k = 0; k < 7; k++)
      r(-26 + k * 2, -17 + k * 2, 52 - 4 * k, 2, k === 0 ? gold : k === 2 ? lit : shade)
    r(1, -53, 11, 3, '#ff527b')
    r(1, -50, 7, 2, '#ec3367')
    r(-26, -19, 9, 2, paper)
  } else {
    for (let k = 0; k < 40; k++) {
      const a = (k * Math.PI) / 20
      r(Math.cos(a) * 21 - 1, Math.sin(a) * 21 - 34, 3, 3, lit)
      if (k % 5 === 0) r(Math.cos(a + t * 0.0006) * 25 - 1, Math.sin(a + t * 0.0006) * 25 - 34, 3, 3, paper)
    }
    tower(-20, 25, 10)
    tower(10, 25, 10)
    tower(-13, 36, 9)
    tower(4, 36, 9)
    tower(-5, 46, 10)
    for (let k = 0; k < 9; k++)
      r(-4 + Math.floor(k / 2), -46 - k, 9 - 2 * Math.floor(k / 2), 1, k % 2 ? paper : lit)
    r(-1, -60, 2, 9, lit)
  }
  for (let k = 0; k < 6; k++)
    r(-27 + k * 4, k * 2, 54 - k * 8, 2, k === 0 ? lit : k === 1 ? steel : k % 2 ? hull : shade)
  r(-5, 12, 10, 2, lit)
  r(-3, 14, 6, Math.floor(4 + 3 * Math.sin(t / 140)), paper)
  c.restore()
}
export function skyline(
  c: CanvasRenderingContext2D,
  w: number,
  offset: number,
  route: Landmark[],
  lobby = false,
) {
  if (!route.length) return
  c.save()
  c.globalAlpha *= 0.83
  route.forEach(({ id, level }, i) => {
    const delta = position(id)[0] * METRE - offset
    const period = Math.max(w + 120, route.length * 164)
    const x = lobby
      ? (((period * (i + 0.5)) / route.length - ((offset * 0.21) % period) + period) % period) - 60
      : PILOT_X + delta * 0.62
    if (x < -83 || x > w + 83) return
    const y = 178 - (id % 2) * 41
    station(c, stationKind(id), x, y, 1.08 + level * 0.04, offset * 4, level)
  })
  c.restore()
}

export function construction(p: Paint, g: Game, create: CanvasFactory) {
  const { width, left, right } = p.port
  const span = Math.min(708, width - left - right - 30),
    step = span / 3
  const cx = (width + left - right) / 2,
    l = cx - span / 2,
    r = cx + span / 2
  const track = g.track,
    { buildings, stats } = g.land
  const amount = pending(g.profile.lots, stats)
  p.box(l - 1, 54, span + 2, 38, ink)
  p.button(l + 3, 57, 33, 28, { icon: 'back' }, () =>
    g.visitLand((track + TRACKS.length - 1) % TRACKS.length),
  )
  p.text(TRACKS[track].name, l + 83, 72, 14, cyan)
  p.button(l + 130, 57, 33, 28, { icon: 'next' }, () => g.visitLand((track + 1) % TRACKS.length))
  const used = g.profile.lots.length
  const limit = landRestriction(g.profile.lots, plotId(track, 0))
  if (g.connected && span >= 505) p.text('持有 ' + used + '/' + lotLimit, l + 210, 73, 12, lavender)
  if (g.connected) {
    p.button(r - 69, 57, 66, 28, '刷新', () => g.visitLand(track, true), blue, 12)
    if (amount && span > 665) p.text('每日每人首次计奖', cx + 4, 73, 12, lavender)
    if (amount)
      p.button(
        r - 219,
        57,
        140,
        28,
        { icon: 'spark', text: '领取 ' + sparks(amount) },
        () => g.collect(),
        gold,
        13,
      )
    else p.text('其他玩家每日首次经过计奖', r - 81, 73, 12, lavender, 'right', span - 258)
  } else p.text('本机预览 · 联网后可获得访客奖励', r - 12, 73, 12, lavender, 'right', span - 195)
  for (let j = 0; j < 3; j++) {
    const i = g.landPage * 3 + j,
      id = plotId(track, i)
    const kind = stationKind(id),
      { name, color } = stations[kind],
      meters = positions[i][0]
    const b = buildings.find((b) => b.id === id),
      own = b?.owner === g.pilot,
      level = b?.level ?? 0
    const x = l + step * (j + 0.5),
      w = step - 11,
      x0 = x - w / 2
    p.panel(x0, 100, w, 188, night, own ? cyan : b ? color : blue)
    const c = p.ctx
    c.save()
    c.beginPath()
    c.rect(x0 + 3, 103, w - 6, 84)
    c.clip()
    c.drawImage(landscape(TRACKS[track].scene, create), x - 132, 67, 264, 148)
    p.fill(x0, 102, w, 88, b ? '#0d10305e' : '#090c2a8c')
    station(c, kind, x, 170 + Math.sin(j + g.elapsed / 580) * 2, 0.95, g.elapsed, level || 1)
    c.restore()
    p.box(x0 + 6, 106, 54, 19, ink)
    p.text(meters + ' m', x0 + 33, 116, 12, paper)
    if (b) {
      p.box(x0 + w - 47, 106, 41, 19, ink)
      p.text('Lv.' + level, x0 + w - 26, 116, 12, color)
    }
    p.text(name, x0 + 10, 202, 14, color, 'left')
    p.text(
      b ? (own ? '我的' : '#' + b.owner) : '待建',
      x0 + w - 10,
      202,
      11,
      own ? cyan : lavender,
      'right',
      w - 68,
    )
    const traffic = stats[id]
    const week = traffic?.week ?? 0
    const rate = yieldUnits[Math.max(0, level - 1)]
    p.icon('spark', x0 + 18, 228, 21)
    p.text('+' + sparks(rate) + ' / 人', x0 + 32, 228, 12, gold, 'left', w * 0.45)
    const estimate = landValue(id, week)
    p.text('日均 ' + (week / 7).toFixed(1), x0 + w - 8, 228, 11, lavender, 'right', w * 0.42)
    const dialog = (sell = false) => {
      g.building = { id, level, target: Math.min(maxLevel, level + 1), sell }
    }
    if (own) {
      const sw = (w - 26) / 2
      p.button(x0 + 9, 246, sw, 31, '卖地', () => dialog(true), blue, 13)
      if (level < maxLevel) p.button(x0 + w / 2 + 4, 246, sw, 31, '升级', () => dialog(), cyan, 13)
      else p.text('满级', x + sw / 2 + 4, 261, 14, gold)
    } else if (!b) {
      p.button(
        x0 + 10,
        246,
        w - 20,
        31,
        { icon: 'spark', text: sparks(estimate) + ' 建造' },
        () => dialog(),
        !limit && g.profile.units >= estimate ? gold : blue,
        13,
      )
    } else {
      p.box(x0 + 10, 246, w - 20, 31, ink)
      p.text('估价 ' + sparks(estimate), x, 262, 13, lavender, 'center', w - 30)
    }
  }
  for (let j = 0; j < 3; j++) {
    const x = l + step * j + 7
    p.button(
      x,
      303,
      step - 14,
      31,
      positions[j * 3][0] + ' – ' + positions[j * 3 + 2][0] + ' m',
      () => {
        g.landPage = j
      },
      j === g.landPage ? cyan : blue,
      13,
    )
  }
  const order = g.building
  if (!order) return
  const { id, level, target, sell } = order
  const traffic = stats[id],
    week = traffic?.week ?? 0
  const price = buildUnits(id, level, target, week)
  const kind = stationKind(id),
    base = landValue(id, week)
  const lot = g.profile.lots.find((l) => l.id === id)
  p.hits.length = 0
  p.fill(0, 0, width, 360, '#040620d9')
  p.panel(cx - 212, 33, 424, 294, night, stations[kind].color)
  p.text('小喷友  ·  ' + TRACKS[track].name + '  ·  ' + position(id)[0] + ' m  ·  ' + stations[kind].name, cx, 57, 16, paper)
  p.fill(cx - 191, 73, 382, 2, blue)
  p.box(cx - 188, 85, 120, 109, ink)
  station(p.ctx, kind, cx - 128, 153, 1, g.elapsed, sell ? level : target)
  p.text('Lv.' + (sell ? level : target), cx - 128, 184, 13, gold)
  const line = (label: string, value: string, y: number, color = paper) => {
    p.text(label, cx - 53, y, 13, lavender, 'left', 127)
    p.text(value, cx + 186, y, 14, color, 'right', 108)
  }
  line('前 7 天日均过路', (week / 7).toFixed(1) + ' 人', 95)
  line('地价  ×' + landFactor(week).toFixed(2), sparks(base), 118, gold)
  if (sell && lot) {
    const sale = resale(lot, traffic)
    line('土地回收  75%', '+' + sparks(sale.land), 141)
    line('建筑回收  50%', '+' + sparks(sale.building), 164)
    line('待领火花', '+' + sparks(sale.unclaimed), 187)
    p.icon('spark', cx - 75, 218, 30)
    p.text('到账  +' + sparks(sale.total), cx + 16, 220, 18, gold, 'center', 152)
    p.text('售给系统后拆除建筑，地块重新开放', cx, 248, 13, lavender)
    p.button(
      cx + 8,
      269,
      180,
      39,
      '确认卖给系统',
      () => g.construct({ kind: 'sellLand', id, level, quote: sale.total }),
      gold,
      15,
    )
  } else {
    line(level ? '建筑补差价' : '建筑费用', String(constructionCost[target] - constructionCost[level]), 141)
    line('每位访客', '+' + sparks(yieldUnits[target - 1]), 164, cyan)
    line('本次消耗', sparks(price) + ' 火花', 187, gold)
    for (let i = 1; i <= maxLevel; i++) {
      const x = cx - 189 + (i - 1) * 38
      if (i <= level) {
        p.box(x, 207, 32, 29, ink)
        p.text(String(i), x + 16, 222, 12, lavender)
      } else
        p.button(
          x,
          207,
          32,
          29,
          String(i),
          () => {
            order.target = i
          },
          target === i ? cyan : blue,
          13,
        )
    }
    const blocked = (!level && limit) || (price > g.profile.units ? '火花不足' : '')
    p.text(
      blocked ||
        (g.connected
          ? '每图限持 1 块 · 总计 ' + lotLimit + ' 块 · 每人每天首次经过计奖'
          : '本机预览 · 无访客奖励'),
      cx,
      254,
      12,
      blocked ? gold : lavender,
    )
    if (blocked) {
      p.box(cx + 8, 269, 180, 39, ink)
      p.text(level ? '确认升级' : '确认建造', cx + 98, 288, 15, lavender)
    } else
      p.button(
        cx + 8,
        269,
        180,
        39,
        level ? '确认升级' : '确认建造',
        () => g.construct({ kind: 'build', id, level, target, quote: price }),
        gold,
        15,
      )
  }
  p.button(cx - 188, 269, 180, 39, '取消', () => {
    g.building = undefined
  })
}
