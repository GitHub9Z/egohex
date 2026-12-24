import { rule } from '@/lib/miniBalance'
import { shortName, type Portraits } from './avatar'
import { pilotName } from '@/lib/miniPort'
import { exitDirection } from '@/lib/jetLoot'
import { activeSkill, SKILLS } from '@/lib/jetSkills'
import { handling } from '@/lib/jetMounts'
import type { Icon } from './icons'
import { creditMeters } from '@/lib/miniGame'
import { HZ, hovering, runeMeters } from '@/lib/jetRun'
import { supplies, manual } from '@/lib/miniKit'
import { appraisal, cargoValue, treasure } from '@/lib/treasures'
import type { Game } from './game'
import { blue, cyan, gold, ink, lavender, night, paper, type Paint } from './paint'
import { sparks, UNIT } from './profile'
import { HEIGHT } from './host'
import { CONTROL_HEIGHT, HUD, type World } from './world'

function titleWidth(p: Paint) {
  const { width, capsule, left } = p.port
  return Math.min(82, Math.max(0, width - capsule - 6 - left - 10 - 157 - 9 * 24))
}

function gameTitle(p: Paint) {
  const space = titleWidth(p)
  if (space < 52) return
  const x = p.port.width - p.port.capsule - 4 - space / 2
  p.title('小喷友', x, 25, 18, gold, space - 6)
}

const combos = ['星屑', '星芒', '流光', '辉光', '星河', '极光', '完美共鸣']
export function cockpit(p: Paint, g: Game, portraits: Portraits, rune: World['rune']) {
  const { width: w, left, right, bottom, capsule } = p.port
  const s = g.run,
    h = s.hunt
  const x = left + 10
  p.fill(0, 0, w, HUD, ink)
  p.fill(0, HUD - 2, w, 2, blue)
  p.button(x, 9, 36, 32, { icon: 'pause' }, () => g.pause(), blue, 18)
  p.score(s.meters + ' m', x + 49, 15, 21, 'distance', 94)
  // Match the website's 170 ms pickup pulse, using the 60 Hz simulation clock.
  const age = g.screen === 'flight' ? s.tick - s.coinAt : 10
  const pulse = Math.max(0, 1 - age / 10) ** 2
  p.icon('spark', x + 55, 37, 22 + 2 * pulse)
  p.score((g.income / UNIT).toFixed(4), x + 70, 37, 17 + 1.7 * pulse, age < 3 ? 'pickup' : 'spark', 76)
  const end = w - capsule - 6
  const spare = end - x - 157
  const titleSpace = titleWidth(p)
  const cell = Math.min(38, (spare - titleSpace) / 9)
  const start = x + 150
  for (let i = 0; i < 3 + rule('bag'); i++) {
    const center = start + cell * (i + 0.5) + (i >= 3 ? 7 : 0)
    p.box(center - cell / 2 + 1, 8, cell - 2, 34, night)
    if (i < 3) {
      const id = s.hand[i]
      if (id === undefined) p.text(String(i + 1), center, 26, 12, '#6777aa')
      else {
        rune(p.ctx, center, 25, id)
        p.zone(center - cell / 2, 3, cell, 44, () => g.discard(['card', i, id]))
      }
    } else {
      const id = h?.bag[i - 3]
      if (id) {
        p.relic(id, center, 24, Math.min(1.5, cell / 18))
        p.fill(center - cell / 2 + 4, 39, cell - 8, 2, treasure(id).color)
        p.zone(center - cell / 2, 3, cell, 44, () => g.discard(['item', i - 3, id]))
      } else p.fill(center - 2, 23, 4, 4, blue)
    }
  }
  if (g.screen === 'flight' || g.screen === 'fall') gameTitle(p)
  const sy = HEIGHT - CONTROL_HEIGHT - bottom + 4
  p.fill(0, sy - 4, w, CONTROL_HEIGHT + bottom, ink)
  p.fill(0, sy - 4, w, 2, blue)
  const manualKit = g.loadout?.kit?.filter(manual) ?? []
  const slot = Math.min(48, (w - x - right - 235) / 6)
  let dx = x + 106 + slot * manualKit.length
  function powerIcon(icon: Icon, fn: () => void, text = '') {
    const len = text ? 62 : 32
    p.box(dx, sy + 5, len, 28, night)
    p.icon(icon, dx + 16, sy + 19, 28)
    if (text) p.text(text, dx + 44, sy + 20, 12, gold)
    p.zone(dx, sy, len, 40, fn)
    dx += len + 6
  }
  if (s.power) {
    const power = s.power
    powerIcon(power, () => g.discard(['power', power]), Math.ceil((s.powerUntil - s.tick) / 60) + 's')
  }
  if (s.shield) powerIcon('shield', () => g.discard(['shield']))
  if (s.slotAt > 0) powerIcon('vault', () => g.discard(['slot']))
  if (h?.bag.length && dx < w - right - 112) {
    p.icon('vault', w - right - 98, sy + 18, 28)
    p.text('≈ ' + sparks(cargoValue(h.bag)), w - right - 14, sy + 19, 14, gold, 'right', 66)
  }
  const middle = w / 2
  const note = (icon: Icon, msg: string, color = paper) => {
    p.box(middle - 82, 62, 164, 28, ink)
    p.icon(icon, middle - 60, 76, 28)
    p.text(msg, middle + 13, 77, 14, color, 'center', 124)
  }
  if (h && h.bag.length && h.exit - s.meters <= rule('alert') && h.exit >= s.meters)
    note(
      'gate',
      (h.moving ? '↕  ' : '') + (h.exit - s.meters) + ' m  ' + exitDirection(h, s.y, s.tick),
      cyan,
    )
  else if (h && s.tick - h.found < 70 && h.latest) {
    const item = treasure(h.latest)
    note('bubble', item.name + '  ' + h.bag.length + '/' + rule('bag'), item.color)
  } else if (s.tick - s.dealt < 72 && s.handRank >= 0)
    note('rush', combos[s.handRank] + '  +' + runeMeters(s, s.handRank) + ' m', gold)
  else if (hovering(s)) {
    // Launch assist: the pilot holds altitude until the first touch.
    const left = Math.ceil((s.hoverUntil - s.tick) / HZ)
    const blink = Math.floor(s.tick / 20) % 2 ? cyan : paper
    if (s.mounted) note('dragon', handling[s.model].action + ' · ' + handling[s.model].hold, blink)
    else note('up', '按住上升 · 松开下降', blink)
    p.text('悬停 ' + left + ' 秒后开始下落', middle, 102, 12, lavender, 'center', 200)
  } else if (s.mounted && s.tick - s.boarded < 120)
    note('dragon', handling[s.model].action + ' · ' + handling[s.model].hold, cyan)
  else if (s.tick < 124 && g.profile.flights < 3) note('up', '按住升，松开降')
  const elapsed = s.tick - g.passedAt
  if (g.passed && elapsed >= 0 && elapsed < 65) {
    const at = w - right - 67,
      y = 79 - Math.floor(elapsed / 9)
    p.box(at - 97, y - 17, 154, 35, ink)
    portraits.draw(p, g.passed.avatarUrl, at - 78, y, 28)
    p.text(shortName(g.passed.name || pilotName(g.passed.owner), 7), at - 59, y - 6, 12, paper, 'left', 77)
    p.text(
      g.passed.owner === '本机' ? '本机' : '#' + g.passed.owner,
      at - 59,
      y + 7,
      11,
      lavender,
      'left',
      80,
    )
    p.text('Lv.' + g.passed.level, at + 36, y, 12, gold)
  }
  // Reserve each tool's spot for the full flight so another control never
  // moves under the player's finger after a cast or a dismount.

  manualKit.forEach((id, i) => {
    const at = x + 103 + i * slot
    if (!s.tools.includes(id)) {
      p.box(at, sy + 3, slot - 6, 32, night)
      p.icon('check', at + slot / 2 - 3, sy + 19, 15)
      return
    }
    const available = id === 'shield' ? !s.shield : !s.power
    p.button(at, sy, slot - 6, 37, { icon: supplies[id].icon }, () => g.useTool(id), available ? blue : night)
    if (!available) p.box(at, sy, slot - 6, 37, '#08092480')
    else p.fill(at + 5, sy + 32, slot - 16, 2, cyan)
  })
  if (!s.mounted) {
    p.box(x, sy + 2, 93, 34, night)
    p.icon('dragon', x + 19, sy + 19, 26)
    p.text('未骑乘', x + 60, sy + 20, 12, lavender)
    return
  }
  const skill = SKILLS[s.model]
  const ready = s.energy === rule('charge')
  const sx = x
  p.button(
    sx,
    sy,
    94,
    37,
    { icon: 'rush', text: activeSkill(s) ? '释放中' : skill.name },
    () => g.input.enqueue(['skill'], s.tick),
    ready ? gold : night,
    13,
  )
  p.fill(sx + 6, sy + 30, 82, 4, ink)
  p.fill(sx + 6, sy + 30, (s.energy / rule('charge')) * 82, 4, ready ? paper : skill.color)
}

export function interruption(p: Paint, g: Game) {
  const s = g.run,
    x = p.port.width / 2
  const gate = g.screen === 'gate',
    result = g.screen === 'result',
    success = result && g.receipt.extracted
  const bag = s.hunt?.bag ?? []
  p.fill(0, 0, p.port.width, 360, '#080924a8')
  p.panel(x - 185, 58, 370, 240, night, success || gate ? cyan : blue)
  const title = gate ? '撤离？' : !result ? '暂停' : success ? '撤离成功' : '飞行结束'
  gameTitle(p)
  p.title(title, x, result ? 81 : 87, 24, success || gate ? cyan : paper)
  if (result && g.receipt.record) p.icon('trophy', x + 72, 88, 34)
  if (result) {
    const u = Math.min(1, (g.elapsed - g.resultAt) / 970)
    if (u < 1) {
      p.ctx.save()
      p.ctx.globalAlpha = Math.sin(u * Math.PI)
      for (let i = 0; i < 26; i++) {
        const side = i % 2 ? -1 : 1
        const dx = 135 + Math.sin(i * 4) * 28 + u * 65
        const dy = 261 - 200 * Math.sin(u * 2.1) * (0.5 + (i % 9) / 9)
        p.star(x + side * dx, dy, 2 + (i % 4), i % 3 ? gold : cyan)
      }
      p.ctx.restore()
    }
  }
  p.icon('flag', x - 140, 126, 26)
  p.score(s.meters + ' m', x - 123, 125, 16, 'distance', 65)
  p.icon('coin', x - 43, 126, 26)
  p.text(String(s.coins), x - 25, 127, 15, paper, 'left', 55)
  p.icon('spark', x + 54, 126, 28)
  const units = result ? g.receipt.units + Math.round(g.receipt.bonus * UNIT) : g.income
  p.score('+' + (units / UNIT).toFixed(4), x + 71, 125, 16, 'spark', 86)
  if (result && g.lastPacks > 0) {
    p.box(x - 101, 303, 202, 33, ink)
    p.icon('pack', x - 70, 319, 28)
    p.text('获得 ' + g.lastPacks + ' 包 · 去开启', x + 11, 320, 14, gold)
    p.zone(x - 101, 303, 202, 33, () => g.show('packs'))
  }
  if (result) {
    const extra = creditMeters(s.meters, s.perks) - s.meters
    if (extra) p.text('进度 +' + extra + ' m', x - 113, 108, 11, cyan, 'center', 81)
    if (s.perks?.coin) p.text('金币 ×' + (1 + s.perks.coin / 100), x, 108, 11, gold, 'center', 81)
  }
  if (bag.length) {
    bag.forEach((id, i) => {
      const at = x + (i - (bag.length - 1) / 2) * 53,
        item = appraisal(id)
      p.box(at - 24, 144, 48, 52, ink)
      p.relic(id, at, 160, 1.65)
      p.text(sparks(item.price), at, 185, 12, item.color)
    })
    const lost = result && !success
    const label = gate ? '撤离估价' : lost ? '遗失估价' : success ? '入库估价' : '背包估价'
    p.text(label + '  ' + sparks(cargoValue(bag)) + ' 火花', x, 214, 16, lost ? lavender : gold)
  } else {
    p.icon('bubble', x, 165, 38)
    p.text(result ? '已到账' : '放弃不结算', x, 211, 14, lavender)
  }
  if (result && s.slotAt > 0) p.text('含宝箱 +' + g.receipt.bonus, x + 97, 108, 11, gold)
  p.button(x - 158, 239, 146, 38, gate ? '继续飞' : result ? { icon: 'home' } : '放弃', () =>
    gate ? g.show('flight') : result ? g.show('home') : g.abandon(),
  )
  p.button(
    x + 12,
    239,
    146,
    38,
    gate ? { icon: 'gate', text: '撤离' } : { icon: 'play', text: result ? '再来' : '继续飞' },
    () => {
      if (gate) g.extract()
      else if (result) g.start()
      else g.show('flight')
    },
    gate ? cyan : gold,
    16,
  )
}
