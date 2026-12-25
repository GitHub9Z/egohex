import { rule } from '@/lib/miniBalance'
import { TRACKS, PILOT_X } from '@/lib/jetRun'
import { METRE } from '@/lib/jetLoot'
import {
  stations,
  plotId,
  plotIndex,
  plotPages,
  pageOf,
  defaultName,
  prefixes,
  mascots,
  pilotName,
  positions,
  position,
  stationKind,
  pending,
  offlinePending,
  buildUnits,
  landValue,
  buildCost,
  visitorReward,
  landFactor,
  landRestriction,
  resale,
  type Landmark,
} from '@/lib/miniPort'
import { shortName, type Portraits } from './avatar'
import { uiFont } from './type'
import { sparks } from '@/lib/miniGame'
import type { Game } from './game'
import { blue, cyan, gold, ink, lavender, night, paper, type Paint } from './paint'
import { landscape } from '@/components/star-beast/landscapes'
import type { CanvasFactory } from '@/components/star-beast/canvas'

import { station } from './station'

declare const MINI_WEB: boolean

export function skyline(
  c: CanvasRenderingContext2D,
  w: number,
  offset: number,
  route: Landmark[],
  lobby = false,
  portraits?: Portraits,
  drawStation = station,
) {
  if (!route.length) return
  c.save()
  let start = 0,
    end = route.length
  // Flights receive a distance-ordered snapshot. Only draw buildings near the camera.
  if (!lobby) {
    const left = (offset - (PILOT_X + 83) / 0.62) / METRE
    while (start < end) {
      const mid = (start + end) >>> 1
      if (position(route[mid].id)[0] < left) start = mid + 1
      else end = mid
    }
  }
  const period = Math.max(w + 120, route.length * 164)
  for (let i = start; i < route.length; i++) {
    const { id, level, name, owner, avatarUrl } = route[i]
    const delta = position(id)[0] * METRE - offset
    const x = lobby
      ? (((period * (i + 0.5)) / route.length - ((offset * 0.21) % period) + period) % period) - 60
      : PILOT_X + delta * 0.62
    if (!lobby && x > w + 83) {
      if (x > w + 420) break
      portraits?.preload(avatarUrl)
      continue
    }
    if (x < -83 || x > w + 83) continue
    const y = (lobby ? 183 : 203) - (plotIndex(id) % 2) * 43,
      kind = stationKind(id)
    const scale = 1.04 + level * 0.032
    c.save()
    c.globalAlpha *= lobby ? 0.83 : 0.7
    drawStation(c, kind, x, y, scale, offset * 4, level)
    c.restore()
    if (!lobby) {
      const px = Math.round(x),
        py = Math.max(59, Math.round(y - 64 * scale - 16))
      c.save()
      c.globalAlpha *= 0.92
      c.fillStyle = '#0d1030ef'
      c.fillRect(px - 47, py - 14, 94, 28)
      c.fillStyle = stations[kind].color
      c.fillRect(px - 45, py + 13, 90, 1)
      portraits?.paint(c, avatarUrl, px - 34, py, 22)
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.font = uiFont(12)
      c.fillStyle = paper
      c.fillText(shortName(name || pilotName(owner), 6), px - 20, py - 6, 64)
      c.fillStyle = lavender
      c.fillText(owner === '本机' ? owner : '#' + owner, px - 20, py + 6, 64)
      c.restore()
    }
  }
  c.restore()
}

export function seekRail(width: number, left: number, right: number) {
  const span = Math.min(708, width - left - right - 30)
  return { x: (width + left - right - span) / 2 + 58, w: span - 207 }
}
function namePicker(p: Paint, g: Game, cx: number, choice: number) {
  p.hits.length = 0
  p.fill(0, 0, p.port.width, 360, '#040620de')
  p.panel(cx - 193, 57, 386, 241, night, cyan)
  p.text('飞行员昵称', cx, 88, 18, gold)
  const a = Math.floor(choice / mascots.length),
    b = choice % mascots.length
  const column = (x: number, options: string[], i: number, update: (n: number) => number) => {
    const pick = (step: number) => {
      g.rename = update((i + options.length + step) % options.length)
    }
    p.button(x - 80, 132, 36, 36, { icon: 'back' }, () => pick(-1))
    p.text(options[i], x, 150, 23, paper)
    p.button(x + 44, 132, 36, 36, { icon: 'next' }, () => pick(1))
  }
  column(cx - 89, prefixes, a, (n) => n * mascots.length + b)
  column(cx + 89, mascots, b, (n) => a * mascots.length + n)
  p.text(g.connected ? '会显示在航站和航线榜' : '本机试玩', cx, 207, 13, lavender)
  p.button(cx - 166, 237, 150, 36, '取消', () => {
    g.rename = undefined
  })
  p.button(cx + 16, 237, 150, 36, '保存', () => g.saveName(choice), cyan)
}

export function construction(p: Paint, g: Game, create: CanvasFactory, portraits: Portraits) {
  const { width, left, right } = p.port
  const span = Math.min(708, width - left - right - 30),
    step = span / 3
  const cx = (width + left - right) / 2,
    l = cx - span / 2,
    r = cx + span / 2
  const track = g.track,
    { buildings, stats } = g.land
  const amount = g.connected ? pending(g.profile.lots, stats) : offlinePending(g.profile.lots, track, g.now)
  p.box(l - 1, 54, span + 2, 38, ink)
  const mine = buildings.find((b) => b.owner === g.pilot)
  const limit = g.connected ? landRestriction(g.profile.lots, plotId(track, 0)) : undefined
  const rename = () => {
    if (g.connected) return g.show('identity')
    g.rename = g.profile.callsign ?? defaultName(g.pilot)
  }
  const renameLabel = g.connected ? (g.identity ? shortName(g.name, 6) : '同步头像') : g.name + ' · 改名'
  if (MINI_WEB) {
    p.text(TRACKS[track].name, l + 12, 72, 14, cyan)
    p.text(
      g.connected ? '访客计奖' : '本机试玩 · 固定收益',
      l + 86,
      73,
      12,
      lavender,
      'left',
      150,
    )
    const navW = 33,
      gap = 4,
      renameW = 98
    let cursor = r - 3 - renameW
    p.button(cursor, 57, renameW, 28, renameLabel, rename, blue, 12)
    if (g.connected) {
      const refreshX = cursor - gap - 58
      p.button(refreshX, 57, 58, 28, '刷新', () => g.visitLand(track, true), blue, 12)
      cursor = refreshX
      if (amount) {
        const claimW = Math.min(130, span - 283),
          claimX = cursor - gap - claimW
        p.button(claimX, 57, claimW, 28, { icon: 'spark', text: '领取 ' + sparks(amount) }, () => g.collect(), gold, 13)
        cursor = claimX
      } else p.text('每日首次经过计奖', cursor - 8, 73, 12, lavender, 'right', 150)
    }
    const nextX = cursor - gap - navW,
      prevX = nextX - gap - navW
    p.button(prevX, 57, navW, 28, { icon: 'back' }, () =>
      g.visitLand((track + TRACKS.length - 1) % TRACKS.length),
    )
    p.button(nextX, 57, navW, 28, { icon: 'next' }, () => g.visitLand((track + 1) % TRACKS.length))
    if (span > 640) p.text('持有 ' + g.profile.lots.length + '/' + rule('hold'), l + 260, 73, 12, lavender)
  } else {
    p.button(l + 3, 57, 33, 28, { icon: 'back' }, () =>
      g.visitLand((track + TRACKS.length - 1) % TRACKS.length),
    )
    p.text(TRACKS[track].name, l + 83, 72, 14, cyan)
    p.button(l + 130, 57, 33, 28, { icon: 'next' }, () => g.visitLand((track + 1) % TRACKS.length))
    p.button(l + 175, 57, 98, 28, renameLabel, rename, blue, 12)
    if (g.connected) {
      p.button(r - 61, 57, 58, 28, '刷新', () => g.visitLand(track, true), blue, 12)
      if (amount)
        p.button(
          r - Math.min(200, span - 283),
          57,
          Math.min(130, span - 353),
          28,
          { icon: 'spark', text: '领取 ' + sparks(amount) },
          () => g.collect(),
          gold,
          13,
        )
      else p.text('每日首次经过计奖', r - 75, 73, 12, lavender, 'right', span - 356)
    } else p.text('本机试玩 · 固定收益', r - 12, 73, 12, lavender, 'right', span - 298)
    if (span > 578) p.text('持有 ' + g.profile.lots.length + '/' + rule('hold'), l + 318, 73, 12, lavender)
  }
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
    p.box(x0 + 6, 106, 61, 19, ink)
    p.text(meters + 'm', x0 + 36, 116, 12, paper)
    if (b) {
      p.box(x0 + w - 47, 106, 41, 19, ink)
      p.text('Lv.' + level, x0 + w - 26, 116, 12, color)
    }
    p.text(name, x0 + 10, 202, 14, color, 'left')
    if (b?.avatarUrl) portraits.draw(p, b.avatarUrl, x0 + 67, 202, 19)
    p.text(
      b ? shortName(b.name || pilotName(b.owner), 7) : '待建',
      x0 + w - 10,
      202,
      11,
      own ? cyan : lavender,
      'right',
      w - (b?.avatarUrl ? 89 : 68),
    )
    const traffic = stats[id]
    const week = traffic?.week ?? 0
    const rate = visitorReward(Math.max(1, level))
    p.icon('spark', x0 + 18, 228, 21)
    p.text('+' + sparks(rate) + (g.connected ? ' / 人' : ' / 天'), x0 + 32, 228, 12, gold, 'left', w * 0.45)
    const estimate = landValue(id, week) + (level ? 0 : buildCost(1))
    p.text(
      g.connected ? '日均 ' + (week / rule('days')).toFixed(1) : '固定收益',
      x0 + w - 8,
      228,
      11,
      lavender,
      'right',
      w * 0.42,
    )
    const dialog = (sell = false) => {
      g.building = { id, level, target: Math.min(rule('maxLevel'), level + 1), sell }
    }
    if (own) {
      const sw = (w - 26) / 2
      p.button(x0 + 9, 246, sw, 31, '卖地', () => dialog(true), blue, 13)
      if (level < rule('maxLevel')) p.button(x0 + w / 2 + 4, 246, sw, 31, '升级', () => dialog(), cyan, 13)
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
  const bar = seekRail(width, left, right)
  const move = (step: number) => {
    g.landPage = (g.landPage + step + plotPages) % plotPages
  }
  p.button(l + 5, 304, 36, 31, { icon: 'back' }, () => move(-1))
  p.button(r - 131, 304, 36, 31, { icon: 'next' }, () => move(1))
  const focus = bar.x + (bar.w * g.landPage) / (plotPages - 1)
  p.fill(bar.x, 312, bar.w, 4, blue)
  p.fill(bar.x, 312, focus - bar.x, 4, cyan)
  for (let i = 0; i <= 10; i++) p.fill(bar.x + (i * bar.w) / 10 - 1, 309, 2, 10, lavender)
  p.box(focus - 6, 305, 12, 18, gold, 2)
  p.text('0m', bar.x, 334, 11, lavender, 'left')
  p.text('10000m', bar.x + bar.w, 334, 11, lavender, 'right')
  p.text(g.landPage + 1 + ' / ' + plotPages, bar.x + bar.w / 2, 334, 12, cyan)
  p.button(
    r - 83,
    304,
    78,
    31,
    mine ? '我的航站' : '找空地',
    () => {
      if (mine) {
        g.landPage = pageOf(mine.id)
        return
      }
      const occupied = new Set(buildings.map((b) => b.id))
      let vacant = -1
      for (let i = 1; i <= positions.length; i++) {
        const index = (g.landPage * 3 + 2 + i) % positions.length
        const id = plotId(track, index)
        if (occupied.has(id)) continue
        if (vacant < 0) vacant = index
        if (landValue(id, stats[id]?.week) + buildCost(1) <= g.profile.units) {
          vacant = index
          break
        }
      }
      if (vacant >= 0) g.landPage = Math.floor(vacant / 3)
      else g.message('本航线已满')
    },
    mine ? cyan : blue,
    13,
  )
  if (g.rename !== undefined) return namePicker(p, g, cx, g.rename)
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
  p.text(
    '小喷友  ·  ' + TRACKS[track].name + '  ·  ' + position(id)[0] + 'm  ·  ' + stations[kind].name,
    cx,
    57,
    16,
    paper,
  )
  p.fill(cx - 191, 73, 382, 2, blue)
  p.box(cx - 188, 85, 120, 109, ink)
  station(p.ctx, kind, cx - 128, 153, 1, g.elapsed, sell ? level : target)
  p.text('Lv.' + (sell ? level : target), cx - 128, 184, 13, gold)
  const line = (label: string, value: string, y: number, color = paper) => {
    p.text(label, cx - 53, y, 13, lavender, 'left', 127)
    p.text(value, cx + 186, y, 14, color, 'right', 108)
  }
  if (g.connected) line('前 ' + rule('days') + ' 天日均过路', (week / rule('days')).toFixed(1) + ' 人', 95)
  else line('收益方式', '固定收益', 95)
  line('地价  ×' + landFactor(g.connected ? week : 0).toFixed(2), sparks(base), 118, gold)
  if (sell && lot) {
    const sale = resale(lot, traffic)
    line('土地回收  ' + rule('landSale') + '%', '+' + sparks(sale.land), 141)
    line('建筑回收  ' + rule('buildingSale') + '%', '+' + sparks(sale.building), 164)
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
    line(level ? '建筑补差价' : '建筑费用', sparks(buildCost(target) - buildCost(level)), 141)
    line(g.connected ? '每位访客' : '每天固定', '+' + sparks(visitorReward(target)), 164, cyan)
    line('本次消耗', sparks(price) + ' 火花', 187, gold)
    for (let i = 1; i <= rule('maxLevel'); i++) {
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
          ? '每图限持 ' + rule('perTrack') + ' 块 · 总计 ' + rule('hold') + ' 块 · 每人每天首次经过计奖'
          : '本机试玩 · 固定收益，不受用户数量影响 · 不限持有数量'),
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
