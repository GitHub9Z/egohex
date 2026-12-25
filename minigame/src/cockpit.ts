import { rule } from '@/lib/miniBalance'
import { shortName, type Portraits } from './avatar'
import { pilotName } from '@/lib/miniPort'
import { bagSize, exitDirection } from '@/lib/jetLoot'
import { DASH } from '@/lib/jetSkills'
import { gearOf, supplies } from '@/lib/miniKit'
import { CARDS, CARD_COLORS, CARD_TIERS, cardHint } from '@/lib/jetCards'
import { TIPS } from './tips'
import { handling } from '@/lib/jetMounts'
import type { Icon } from './icons'
import { creditMeters } from '@/lib/miniGame'
import { HZ, dashLeft, energyFull, hovering, ultimateReady } from '@/lib/jetRun'
import { appraisal, cargoValue, treasure } from '@/lib/treasures'
import type { Game } from './game'
import { blue, cyan, gold, ink, lavender, night, paper, rose, type Paint } from './paint'
import { sparks, UNIT } from './profile'
import { HEIGHT } from './host'
import { CONTROL_HEIGHT, HUD } from './world'

declare const MINI_WEB: boolean

function titleWidth(p: Paint) {
  const { width, capsule, left } = p.port
  return Math.min(82, Math.max(0, width - capsule - 6 - left - 10 - 157 - 9 * 24))
}

function gameTitle(p: Paint) {
  const space = titleWidth(p)
  if (space < 52) return
  const x = p.port.width - p.port.capsule - (MINI_WEB ? 52 : 4) - space / 2
  p.title('小喷友', x, 25, 18, gold, space - 6)
}

// Break a short sentence into lines of at most `size` characters, at punctuation when possible.
export function wrap(text: string, size: number) {
  const lines: string[] = []
  let rest = text
  while (rest.length > size) {
    const cut = Math.max(rest.lastIndexOf('，', size), rest.lastIndexOf('。', size))
    let at = cut >= size / 2 ? cut + 1 : size
    // Keep numbers and Latin words in one piece.
    const word = /[0-9A-Za-z.%+×-]/
    while (at > 1 && word.test(rest[at - 1]) && word.test(rest[at])) at--
    lines.push(rest.slice(0, at))
    rest = rest.slice(at)
  }
  if (rest) lines.push(rest)
  return lines
}
function ring(p: Paint, x: number, y: number, r: number, width: number, color: string, from = 0, to = 1) {
  const c = p.ctx
  c.beginPath()
  c.arc(x, y, r, -Math.PI / 2 + from * Math.PI * 2, -Math.PI / 2 + to * Math.PI * 2)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}
function disc(p: Paint, x: number, y: number, r: number, color: string) {
  const c = p.ctx
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
}
// Round touch buttons. Each one owns its half of the screen, not just its circle.
function roundButton(
  p: Paint,
  x: number,
  y: number,
  r: number,
  icon: Icon,
  face: string,
  pressed: boolean,
  label: string,
  progress?: number,
) {
  const sink = pressed ? 2 : 0
  disc(p, x, y + 4, r + 3, '#05061acc')
  disc(p, x, y + sink, r, ink)
  disc(p, x, y + sink, r - 3, face)
  disc(p, x - r * 0.18, y - r * 0.2 + sink, r * 0.55, '#ffffff22')
  if (progress !== undefined) {
    ring(p, x, y + sink, r + 1, 5, '#0d1030')
    ring(p, x, y + sink, r + 1, 3, progress >= 1 ? gold : cyan, 0, progress)
  }
  if (pressed) ring(p, x, y + sink, r + 7, 2, '#fff9e9aa')
  p.icon(icon, x, y + sink - 3, r * 1.05)
  p.text(label, x, y + sink + r * 0.55, 11, paper, 'center', r * 1.7)
}
export function cockpit(p: Paint, g: Game, portraits: Portraits) {
  const { width: w, left, right, bottom, capsule } = p.port
  const s = g.run,
    h = s.hunt
  const x = left + 10
  const flight = g.screen === 'flight'
  // The left half casts the ultimate. Registered first, so every visible control wins over it.
  if (flight) p.zone(0, HUD, w / 2, HEIGHT - HUD, () => g.castUltimate())
  p.fill(0, 0, w, HUD, ink)
  p.fill(0, HUD - 2, w, 2, blue)
  p.button(MINI_WEB ? w - capsule - 8 - 36 : x, 9, 36, 32, { icon: 'pause' }, () => g.pause(), blue, 18)
  p.score(s.meters + ' m', x + 49, 15, 21, 'distance', 94)
  // Match the website's 170 ms pickup pulse, using the 60 Hz simulation clock.
  const age = flight ? s.tick - s.coinAt : 10
  const pulse = Math.max(0, 1 - age / 10) ** 2
  p.icon('spark', x + 55, 37, 22 + 2 * pulse)
  p.score((g.income / UNIT).toFixed(4), x + 70, 37, 17 + 1.7 * pulse, age < 3 ? 'pickup' : 'spark', 76)
  // Health: a bar that flashes when hit, with the shield and armour beside it.
  const hx = x + 152,
    bar = Math.min(138, Math.max(84, (w - hx - capsule - 260) * 0.5))
  const share = s.maxHp ? Math.max(0, s.hp) / s.maxHp : 0
  const hurt = s.tick - s.hurt
  p.icon('heart', hx + 8, 18, 20)
  p.box(hx + 20, 10, bar + 4, 15, night, 3)
  p.fill(hx + 22, 12, bar, 11, '#2a1838')
  p.fill(
    hx + 22,
    12,
    Math.round(bar * share),
    11,
    hurt < 8 ? paper : share > 0.6 ? '#5df58d' : share > 0.3 ? gold : '#ff5d6c',
  )
  p.fill(hx + 22, 12, Math.round(bar * share), 3, '#ffffff55')
  p.text(Math.max(0, Math.ceil(s.hp)) + ' / ' + s.maxHp, hx + 24 + bar / 2, 18, 11, paper, 'center', bar)
  let bx = hx + 30 + bar
  if (s.shield) {
    p.icon('shield', bx + 8, 18, 20)
    bx += 20
  }
  if (s.armor) p.text('减伤 ' + s.armor + '%', hx + 20, 37, 11, lavender, 'left', 70)
  if (s.cards.length) p.text('卡牌 ×' + s.cards.length, hx + 92, 37, 11, gold, 'left', 60)
  // Backpack slots. Double tap a relic to drop it.
  const cap = h ? bagSize(h) : 0
  const end = w - capsule - 6
  const room = end - bx - 8
  const cell = Math.min(34, room / Math.max(1, cap))
  for (let i = 0; i < cap; i++) {
    const center = bx + 8 + cell * (i + 0.5)
    p.box(center - cell / 2 + 1, 8, cell - 2, 34, night)
    const id = h?.bag[i]
    if (id) {
      p.relic(id, center, 24, Math.min(1.5, cell / 18))
      p.fill(center - cell / 2 + 4, 39, cell - 8, 2, treasure(id).color)
      p.zone(center - cell / 2, 3, cell, 44, () => g.discard(['item', i, id]))
    } else p.fill(center - 2, 23, 4, 4, blue)
  }
  if (flight || g.screen === 'fall') gameTitle(p)
  // Bottom: the ultimate on the left, the jet on the right, nothing else to read.
  const sy = HEIGHT - CONTROL_HEIGHT - bottom + 4
  p.fill(0, sy - 4, w, CONTROL_HEIGHT + bottom, ink)
  p.fill(0, sy - 4, w, 2, blue)
  const r = 27,
    cy = HEIGHT - bottom - 31
  const full = energyFull(s),
    ready = ultimateReady(s),
    dashing = dashLeft(s) > 0
  const tapped = g.elapsed - g.ultPressAt < 160
  roundButton(
    p,
    left + 46,
    cy,
    r,
    s.mounted ? 'rush' : 'dragon',
    dashing ? '#c98a17' : ready ? '#d9a31e' : s.mounted ? '#2b3a78' : '#22284f',
    tapped,
    dashing ? '冲刺中' : !s.mounted ? '未骑乘' : ready ? DASH.name : Math.floor((s.energy / full) * 100) + '%',
    s.mounted ? (dashing ? dashLeft(s) : s.energy / full) : undefined,
  )
  if (ready && Math.floor(g.elapsed / 300) % 2) ring(p, left + 46, cy, r + 9, 2, gold)
  roundButton(p, w - right - 46, cy, r, 'up', g.input.thrust ? '#1f8f9a' : '#2b3a78', g.input.thrust, '喷气')
  if (h?.bag.length) {
    p.icon('vault', w / 2 - 34, sy + 19, 24)
    p.text('≈ ' + sparks(cargoValue(h.bag)), w / 2 - 18, sy + 20, 13, gold, 'left', 90)
  }
  const middle = w / 2
  const note = (icon: Icon, msg: string, color = paper) => {
    p.box(middle - 82, 62, 164, 28, ink)
    p.icon(icon, middle - 60, 76, 28)
    p.text(msg, middle + 13, 77, 14, color, 'center', 124)
  }
  if (h && (h.bag.length || h.keep) && h.exit - s.meters <= rule('alert') && h.exit >= s.meters)
    note(
      'gate',
      (h.moving ? '↕  ' : '') + (h.exit - s.meters) + ' m  ' + exitDirection(h, s.y, s.tick),
      cyan,
    )
  else if (h && s.tick - h.found < 70 && h.latest) {
    const item = treasure(h.latest)
    note('bubble', item.name + '  ' + h.bag.length + '/' + cap, item.color)
  } else if (h?.replaced && s.tick - h.revealed < 70 && h.skipped) note('bag', '背包已满', gold)
  else if (hovering(s)) {
    // Launch assist: the pilot holds altitude until the first touch.
    const left = Math.ceil((s.hoverUntil - s.tick) / HZ)
    const blink = Math.floor(s.tick / 20) % 2 ? cyan : paper
    if (s.mounted) note('dragon', handling[s.model].action + ' · ' + handling[s.model].hold, blink)
    else note('up', '按住右侧喷气上升', blink)
    p.text('悬停 ' + left + ' 秒后开始下落', middle, 102, 12, lavender, 'center', 200)
  } else if (s.mounted && s.tick - s.boarded < 120)
    note('dragon', handling[s.model].action + ' · ' + handling[s.model].hold, cyan)
  else if (s.tick < 124 && g.profile.flights < 3) note('up', '右侧喷气 · 左侧大招')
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
}
// Roguelike draft: the flight waits until one card is chosen.
export function cardChoice(p: Paint, g: Game) {
  const offer = g.run.offer
  if (!offer) return
  const { width: w } = p.port
  p.hits.length = 0
  p.fill(0, 0, w, HEIGHT, '#060820d0')
  p.title('选择一张卡牌', w / 2, 74, 24, gold)
  p.text('三选一，效果持续到本局结束', w / 2, 100, 13, lavender)
  const cw = Math.min(158, (w - 80) / 3),
    ch = 196,
    gap = 14
  const x0 = w / 2 - (cw * 3 + gap * 2) / 2
  offer.forEach((id, i) => {
    const card = CARDS[id],
      level = g.run.offerLevels?.[i] ?? 1,
      color = CARD_COLORS[card.tier - 1],
      cx = x0 + i * (cw + gap),
      top = 118
    p.box(cx - 3, top - 3, cw + 6, ch + 6, ink, 6)
    p.box(cx, top, cw, ch, color, 6)
    p.box(cx + 4, top + 4, cw - 8, ch - 8, night, 5)
    p.fill(cx + 10, top + 10, cw - 20, 2, color)
    p.text(CARD_TIERS[card.tier - 1] + '色 · Lv.' + level, cx + cw / 2, top + 24, 11, color)
    disc(p, cx + cw / 2, top + 66, 30, '#ffffff10')
    p.icon(card.icon as Icon, cx + cw / 2, top + 66, 46)
    p.title(card.name, cx + cw / 2, top + 114, 19, color, cw - 16)
    wrap(cardHint(id, level), Math.max(6, Math.floor((cw - 20) / 13))).forEach((line, k) =>
      p.text(line, cx + cw / 2, top + 142 + k * 17, 13, paper, 'center', cw - 14),
    )
    p.zone(cx, top, cw, ch, () => g.chooseCard(i))
  })
}
export function tipPanel(p: Paint, g: Game) {
  const tip = g.tip && TIPS[g.tip]
  if (!tip) return
  const { width: w } = p.port
  p.hits.length = 0
  p.fill(0, 0, w, HEIGHT, '#060820b8')
  const x = w / 2
  p.panel(x - 170, 96, 340, 168, night, cyan)
  p.icon(tip.icon, x - 128, 140, 48)
  p.title(tip.title, x - 92, 132, 20, gold, 240, 'left')
  wrap(tip.text, 17).forEach((line, k) => p.text(line, x - 92, 160 + k * 19, 13, paper, 'left', 250))
  p.button(x - 60, 216, 120, 34, '知道了', () => g.closeTip(), cyan, 15)
  p.zone(0, 0, w, HEIGHT, () => g.closeTip())
}

export function interruption(p: Paint, g: Game) {
  const s = g.run,
    x = p.port.width / 2
  const gate = g.screen === 'gate',
    result = g.screen === 'result',
    success = result && g.receipt.extracted
  const bag = s.hunt?.bag ?? []
  const worn = (g.loadout?.kit ?? []).filter((id) => gearOf(id))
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
  } else if (worn.length && !result) {
    worn.forEach((id, i) => p.icon(supplies[id].icon, x + (i - (worn.length - 1) / 2) * 53, 166, 40))
    p.text(gate ? '撤离可带回装备' : '坠毁会遗失装备', x, 211, 14, gate ? cyan : gold)
  } else {
    p.icon('bubble', x, 165, 38)
    p.text(result ? '已到账' : '放弃不结算', x, 211, 14, lavender)
  }
  if (result && worn.length)
    p.text(
      (success ? '装备已带回：' : '装备已遗失：') + worn.map((id) => supplies[id].name).join('、'),
      x,
      229,
      11,
      success ? cyan : rose,
      'center',
      330,
    )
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
