import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'
const hooks = loadServerModules()
const { preparedRun, flightLoadout, fresh } = await import('../../src/lib/miniGame.ts')
const J = await import('../../src/lib/jetRun.ts')
const { applyAction, activeSkill } = await import('../../src/lib/jetSkills.ts')
const { CARDS, CARD_IDS, drawOffer, pickCard, cardHint } = await import('../../src/lib/jetCards.ts')
const { newHunt, bagSize } = await import('../../src/lib/jetLoot.ts')
const { rule } = await import('../../src/lib/miniBalance.ts')
hooks.deregister()
const { advance, newRun, replaySegment, PILOT_X, METRE } = J

const flight = (kit = [], perks = {}, seed = 7) =>
  preparedRun(seed, 0, { perks, buildings: [], kit, rogue: true })
const classic = (seed = 7) => preparedRun(seed, 0, { perks: {}, buildings: [], kit: [] })
// Put a hazard right in front of the pilot, at the pilot's height.
function hazard(s, kind, dx = 28) {
  s.gates.splice(s.next, 0, {
    kind,
    x: s.scroll + PILOT_X + dx,
    y: s.y,
    lucky: false,
    draw: 0,
    center: Math.round(s.y),
    half: 25,
    angle: 0,
    lock: -1,
    picked: true,
    broken: false,
    close: false,
  })
}
// A pickup exactly on the pilot.
function drop(s, fields) {
  s.pickups.splice(s.first, 0, { x: s.scroll + PILOT_X + 1, y: s.y, taken: 0, mount: false, ...fields })
}
// Fly level, no input needed, until the condition or a time limit.
function until(s, done, limit = 120) {
  for (let i = 0; i < limit && !done(); i++) {
    s.vy = 0
    advance(s, s.vy > 0)
  }
}
const mount = (s, model = 'bike') => Object.assign(s, { mounted: true, model, boarded: -1000, bailed: -1000 })

test('导弹击中骑乘玩家只会打掉坐骑，不再直接坠毁；旧版航班保持原判定', () => {
  const s = mount(flight())
  s.tick = 300
  hazard(s, 'rocket', 40)
  until(s, () => !s.mounted)
  assert.equal(s.mounted, false)
  assert.equal(s.crashed, false)
  assert.equal(s.hp, s.maxHp)
  assert.equal(s.bailed, s.tick)
  // The same hit in a 1.8 flight still crashes, so older replays stay valid.
  const old = mount(classic())
  old.tick = 300
  hazard(old, 'rocket', 40)
  until(old, () => old.crashed)
  assert.equal(old.crashed, true)
})

test('受击按护甲扣血并短暂无敌，护盾先挡，生命归零才坠毁，不屈与复苏各救一次', () => {
  const s = flight(['vest3'])
  assert.equal(s.armor, rule('vestStat3'))
  s.tick = 300
  hazard(s, 'arc')
  until(s, () => s.hurt === s.tick)
  const hit = Math.round((rule('dmgArc') * (100 - s.armor)) / 100)
  assert.equal(s.damage, hit)
  assert.equal(s.hp, s.maxHp - hit)
  // Another hazard inside the invulnerable window does nothing.
  const at = s.tick
  hazard(s, 'laser', 6)
  for (let i = 0; i < 10; i++) advance(s, false)
  assert.equal(s.hp, s.maxHp - hit)
  assert.equal(s.hurt, at)
  // A shield takes the next hit instead of health.
  s.tick += rule('iframes')
  s.shield = true
  hazard(s, 'arc')
  until(s, () => !s.shield)
  assert.equal(s.hp, s.maxHp - hit)
  // Lethal damage: grit leaves 1, the revive chip restores a share, then a crash.
  s.tick += rule('iframes')
  Object.assign(s, { hp: 1, grit: 1, revive: true })
  for (const expected of [1, Math.round((s.maxHp * rule('reviveHp')) / 100)]) {
    s.tick += rule('iframes')
    s.hp = 1
    hazard(s, 'arc')
    until(s, () => s.hurt === s.tick)
    assert.equal(s.hp, expected)
    assert.equal(s.crashed, false)
  }
  s.tick += rule('iframes')
  s.hp = 1
  hazard(s, 'arc')
  until(s, () => s.crashed)
  assert.equal(s.crashed, true)
  assert.equal(s.hp, 0)
})

test('头盔加生命、护甲减伤、背包决定可带回数量，部件的旧符文属性换成防御与生命', () => {
  const plain = flight()
  assert.equal(plain.maxHp, rule('hp'))
  assert.equal(bagSize(plain.hunt), rule('bag0'))
  const geared = flight(['helm5', 'vest2', 'pack4', 'revive'], { vitality: 20, defense: 7 })
  assert.equal(geared.maxHp, rule('hp') + rule('helmStat5') + 20)
  assert.equal(geared.hp, geared.maxHp)
  assert.equal(geared.armor, rule('vestStat2') + 7)
  assert.equal(bagSize(geared.hunt), rule('packStat4'))
  assert.equal(geared.revive, true)
  assert.equal(geared.hunt.keep, 3)
  // A 1.8 flight keeps its classic six-slot bag and no health.
  assert.equal(bagSize(classic().hunt), rule('bag'))
  assert.equal(classic().maxHp, 0)
  // Head styles that aimed runes now reduce damage. Back styles that extended rune dashes add health.
  const look = { ...fresh(), album: { ...fresh().album } }
  const old = flightLoadout(look, [], [])
  const rogue = flightLoadout(look, [], [], undefined, true)
  assert.equal(old.rogue, undefined)
  assert.equal(rogue.rogue, true)
})

test('卡牌三选一来自本局独立随机流，选择可回放，未选择时默认取第一张', () => {
  const a = flight(),
    b = flight()
  for (const s of [a, b]) {
    s.tick = 100
    drop(s, { power: 'card' })
    advance(s, false)
  }
  assert.equal(a.offer.length, 3)
  assert.equal(new Set(a.offer).size, 3)
  assert.deepEqual(a.offer, b.offer)
  assert.ok(a.offer.every((id) => CARDS[id]))
  // A choice refers to the exact slot and its card.
  assert.equal(applyAction(a, [a.tick, 'pick', 1, a.offer[2]]), false)
  assert.equal(applyAction(a, [a.tick + 1, 'pick', 1, a.offer[1]]), false)
  const chosen = a.offer[1]
  assert.equal(applyAction(a, [a.tick, 'pick', 1, chosen]), true)
  assert.equal(a.offer, null)
  assert.deepEqual(a.cards, [chosen])
  // Picking never blocks a following action, unlike tools and the ultimate.
  assert.equal(a.acted, -100)
  const first = b.offer[0]
  advance(b, false)
  assert.deepEqual(b.cards, [first])
  // Classic flights have no cards.
  const old = classic()
  drop(old, { power: 'card' })
  advance(old, false)
  assert.equal(old.offer, null)
})

test('卡牌种类、等级上限、同类上限与随机等级', () => {
  assert.ok(CARD_IDS.length >= 25)
  assert.equal(new Set(CARD_IDS.map((id) => CARDS[id].name)).size, CARD_IDS.length)
  for (const id of CARD_IDS) {
    assert.ok(CARDS[id].maxLevel >= 3, id)
    assert.ok(CARDS[id].maxCopies >= 1, id)
    assert.ok(cardHint(id, 1).length > 0, id)
  }
  const a = flight(),
    b = flight()
  a.tick = b.tick = 100
  const offer = drawOffer(a)
  assert.equal(offer.length, 3)
  assert.equal(new Set(offer).size, 3)
  assert.equal(a.offerLevels.length, 3)
  offer.forEach((id, i) => assert.ok(a.offerLevels[i] >= 1 && a.offerLevels[i] <= CARDS[id].maxLevel))
  assert.deepEqual(drawOffer(b), offer)
  assert.deepEqual(b.offerLevels, a.offerLevels)
  // A card type disappears from the offer pool after its copy limit.
  const capped = flight()
  capped.tick = 100
  const id = 'mend'
  capped.cards = Array(CARDS[id].maxCopies).fill(id)
  capped.cardLevels = { [id]: Array(CARDS[id].maxCopies).fill(1) }
  assert.ok(!drawOffer(capped).includes(id))
  // Once every type is capped, a card pickup no longer opens an offer.
  const exhausted = flight()
  exhausted.tick = 100
  exhausted.cards = CARD_IDS.flatMap((id) => Array(CARDS[id].maxCopies).fill(id))
  exhausted.cardLevels = Object.fromEntries(CARD_IDS.map((id) => [id, Array(CARDS[id].maxCopies).fill(1)]))
  assert.deepEqual(drawOffer(exhausted), [])
  assert.equal(exhausted.offerLevels, null)
  // Levels are rolled per offer and are not fixed to 1.
  const levels = new Set()
  for (let seed = 1; seed <= 40; seed++) {
    const s = flight([], {}, seed)
    s.tick = 100
    drawOffer(s)
    s.offerLevels.forEach((level) => levels.add(level))
  }
  assert.ok(levels.has(1))
  assert.ok([...levels].some((level) => level > 1))
})

test('卡牌等级按选择时的随机等级结算并受护甲上限约束', () => {
  const s = flight()
  s.tick = 100
  s.hp = 50
  s.offer = ['mend']
  s.offerLevels = [3]
  pickCard(s, 0)
  assert.equal(s.hp, 75)
  assert.deepEqual(s.cardLevels.mend, [3])
  assert.equal(s.offerLevels, null)
  const armored = flight()
  armored.tick = 100
  armored.armor = rule('armorCap') - 1
  armored.offer = ['plate']
  armored.offerLevels = [3]
  pickCard(armored, 0)
  assert.equal(armored.armor, rule('armorCap'))
})

test('极速提高且各平台共用同一套 rogue 规则', () => {
  assert.ok(rule('accel') > 130)
  assert.ok(J.speed(3600, 0, true) > 170)
  assert.equal(flight().rogue, true)
  assert.equal(flightLoadout(fresh(), [], [], undefined, true).rogue, true)
})

test('新版航班的选择、冲刺与输入可在服务端逐帧回放', () => {
  const s = flight(['boost'], {}, 11)
  const actions = []
  const edges = []
  let held = false
  while (s.tick < 1500 && !s.ended) {
    if (s.offer) {
      const action = [s.tick, 'pick', 2, s.offer[2]]
      assert.ok(applyAction(s, action))
      actions.push(action)
    }
    if (J.ultimateReady(s) && applyAction(s, [s.tick, 'skill'])) actions.push([s.tick, 'skill'])
    const want = s.y > (s.gates[s.next]?.y ?? 120)
    if (want !== held) {
      edges.push(s.tick)
      held = want
    }
    advance(s, held)
  }
  const replayed = replaySegment(flight(['boost'], {}, 11), {
    id: 't',
    track: 0,
    ticks: s.tick,
    edges,
    actions,
  })
  assert.ok(replayed)
  assert.deepEqual(replayed, s)
})

test('骑乘时捡到坐骑道具会换成另一只坐骑，旧版航班骑乘中不会换', () => {
  const s = mount(flight(), 'bike')
  s.tick = 200
  drop(s, { mount: true })
  advance(s, false)
  assert.equal(s.mounted, true)
  assert.notEqual(s.model, 'bike')
  assert.equal(s.boarded, s.tick)
  assert.equal(s.got, 'reroll')
  const old = mount(classic(), 'bike')
  old.tick = 200
  drop(old, { mount: true })
  advance(old, false)
  assert.equal(old.model, 'bike')
})

test('没有符文和凑三冲刺；道具与撤离点更稀疏', () => {
  const s = flight(),
    old = classic()
  // Steer through each gate's centre, where a 1.8 flight collects its runes.
  const aim = (r) => r.y + r.vy * 0.185 > r.gates[r.next].y
  for (let i = 0; i < 1200; i++) {
    if (!s.ended) advance(s, aim(s))
    if (!old.ended) advance(old, aim(old))
  }
  assert.deepEqual(s.hand, [])
  assert.equal(s.handRank, -1)
  assert.ok(!s.gates.some((g) => g.picked))
  assert.ok(old.gates.some((g) => g.picked) || old.handRank >= 0)
  // Fly both courses invulnerably over the same 3 km and count what they offered.
  const offered = (r) => {
    const seen = new Set()
    r.rushEnd = 1e12
    while (r.scroll < 30000) {
      for (const p of r.pickups) if (p.power) seen.add(p)
      advance(r, r.y > 120)
    }
    const kinds = [...seen].map((p) => p.power)
    return { tools: kinds.filter((k) => k !== 'slot' && k !== 'card').length, cards: kinds.filter((k) => k === 'card').length }
  }
  const a = offered(newRun(5, 'bike', 0, true, true, {}, true)),
    b = offered(newRun(5, 'bike', 0, true, true, {}))
  assert.ok(a.tools < b.tools * 0.8, a.tools + ' vs ' + b.tools)
  assert.ok(a.cards >= 8)
  assert.equal(b.cards, 0)
  assert.ok(newHunt(5, 0, true).exit >= rule('rogueFirstExit'))
  assert.ok(newHunt(5, 0).exit < rule('rogueFirstExit'))
})

test('所有坐骑的大招都是无敌冲刺一段距离，能量攒得更慢', () => {
  for (const model of J.DRAGONS) {
    const s = mount(flight(), model)
    s.tick = 400
    assert.equal(applyAction(s, [s.tick, 'skill']), false)
    s.energy = rule('ultCharge')
    assert.ok(J.ultimateReady(s))
    assert.equal(applyAction(s, [s.tick, 'skill']), true)
    assert.equal(activeSkill(s), null)
    assert.ok(J.rushing(s))
    assert.ok(Math.abs(J.dashLeft(s) - 1) < 1e-9)
    assert.ok(Math.abs(J.worldSpeed(s) / J.speed(s.tick, s.track, true) - rule('dashSpeed')) < 1e-9)
    const end = s.rushEnd
    assert.equal(end - s.scroll, rule('dash') * METRE)
    // Obstacles break on contact during the dash, without damage or losing the mount.
    hazard(s, 'arc', 20)
    hazard(s, 'rocket', 60)
    for (let i = 0; i < 40; i++) advance(s, false)
    assert.equal(s.mounted, true)
    assert.equal(s.hp, s.maxHp)
    while (J.rushing(s)) advance(s, false)
    assert.ok(s.scroll >= end)
  }
  // Riding the same time charges a classic ultimate fully, but not the new one.
  const s = mount(flight(), 'bike')
  s.energy = 0
  s.hunt = undefined
  for (let i = 0; i < rule('charge'); i++) {
    // Stay guarded and skip coins, so only riding time charges.
    s.vy = 0
    s.boarded = s.tick
    s.pickups.length = s.first
    advance(s, false)
  }
  // The classic ultimate charged rule('charge') points in this time from riding alone.
  assert.ok(Math.abs(s.energy - rule('ultAuto') * rule('charge')) < 1e-9)
  assert.ok(s.energy < rule('ultCharge') * 0.6)
})

test('第一次遇到某种道具或受击时暂停并说明一次，飞行中的手指不会误关，换局不再提示', async () => {
  const { simulate } = await import('./host.mjs')
  const { waitForCard } = await import('./route.mjs')
  const hooks = loadServerModules()
  const { TIPS } = await import('../src/tips.ts')
  hooks.deregister()
  const titles = Object.values(TIPS).map((t) => t.title)
  const g = simulate('douyin', { width: 780 })
  g.tap('起飞')
  let title
  for (let i = 0; i < 3000 && !title; i++) {
    g.step(1000 / 60)
    if (g.labels.has('知道了')) title = titles.find((t) => g.labels.has(t))
  }
  assert.ok(title, 'no explanation appeared')
  // An immediate tap from a flying finger is ignored.
  g.touch(true)
  g.touch(false)
  g.step(0)
  assert.ok(g.labels.has('知道了'))
  waitForCard(g)
  g.tap('知道了')
  assert.ok(!g.labels.has('知道了'))
  const kind = Object.entries(TIPS).find(([, t]) => t.title === title)[0]
  assert.deepEqual(g.stored.tips, [kind])
  // A new device session with the same save remembers it.
  const next = simulate('douyin', { width: 780, stored: g.stored })
  assert.deepEqual(next.stored.tips, [kind])
})
