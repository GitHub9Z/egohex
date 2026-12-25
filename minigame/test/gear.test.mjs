import assert from 'node:assert/strict'
import test from 'node:test'
import { simulate } from './host.mjs'
import { friend, friendHost } from './friend-host.mjs'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'
const hooks = loadServerModules()
const { CARDS, STARTER } = await import('../../src/lib/starBeast.ts')
const { ability, perksFor } = await import('../../src/lib/miniPerks.ts')
const { fresh, changeInventory, creditProgress, flightLoadout, creditMeters } = await import(
  '../../src/lib/miniGame.ts'
)
const { setId, albumSet, tradeRates, availablePacks, openPacks, restoreAlbum } = await import(
  '../../src/lib/miniAlbum.ts'
)
const { newRun, advance, flightUnits, guarding, PILOT_X, runeMeters, startPower, START_HOVER, hovering } = await import(
  '../../src/lib/jetRun.ts'
)
const { preparedRun } = await import('../../src/lib/miniGame.ts')
const { applyAction, CHARGE, SKILLS } = await import('../../src/lib/jetSkills.ts')
const { rule } = await import('../../src/lib/miniBalance.ts')
const { buildUnits, landValue, resale, transactLand, yieldUnits, maxLevel } = await import(
  '../../src/lib/miniPort.ts'
)
const { recordPasses } = await import('../../server/minigame/ports.ts')
const { showcase, readShowcase } = await import('../src/showcase.ts')
hooks.deregister()

test('165 个部件绑定十二项能力，三档逐级增加，初始装备无加成', () => {
  const stats = new Map()
  const parts = CARDS.filter((c) => c.slot !== 'scene' && c.tier !== 'N')
  assert.equal(parts.length, 165)
  for (const card of parts) {
    const { key, value } = ability(card)
    if (!stats.has(key)) stats.set(key, {})
    stats.get(key)[card.tier] = value
  }
  assert.equal(stats.size, 12)
  for (const [name, { R, SR, SSR }] of stats) assert.ok(R > 0 && R < SR && SR < SSR, name)
  assert.deepEqual(perksFor(STARTER), {})
  assert.deepEqual(perksFor({ head: 'eclipse', body: 'eclipse', back: 'sunwing' }), {
    coin: 25,
    guard: 36,
    miles: 20,
  })
  assert.equal(flightUnits(100, 30, 1, { coin: 25, miles: 20 }), 2325)
  assert.equal(creditMeters(100, { miles: 20 }), 120)
})
test('模拟拾取、磁铁扫描边界、计时、上龙保护、开局能量与主动技能', () => {
  function grab(perks, dx, drop = {}, starter) {
    const s = newRun(7, 'bike', 0, true, true, perks)
    if (starter) startPower(s, starter)
    s.pickups = [{ x: PILOT_X + dx, y: 127, mount: false, taken: 0, ...drop }]
    advance(s, false)
    return s
  }
  assert.equal(grab({}, 33).coins, 0)
  assert.equal(grab({ magnet: 12 }, 33).coins, 1)
  assert.equal(grab({ magnet: 12 }, 97, {}, 'magnet').coins, 1)
  assert.equal(grab({ pickup: 12 }, 46, { power: 'shield' }).shield, true)
  assert.equal(grab({}, 46, { power: 'shield' }).shield, false)
  assert.equal(grab({ duration: 54 }, 5, { power: 'double' }).powerUntil, 1 + Math.round(60 * rule('drop_double')) + 54)
  assert.equal(grab({ launch: 54 }, 300, {}, 'magnet').powerUntil, 294)
  const mount = grab({ charge: 25, guard: 36, skill: 24 }, 2, { mount: true })
  assert.equal(mount.energy, CHARGE / 4 + 1)
  mount.tick = mount.boarded + 125
  assert.ok(guarding(mount))
  mount.tick++
  assert.ok(!guarding(mount))
  mount.energy = CHARGE
  assert.ok(applyAction(mount, [mount.tick, 'skill']))
  assert.equal(mount.skillUntil - mount.tick, SKILLS[mount.model].duration + 25)
})
test('开局不点屏时悬停至多四秒，第一次按下即恢复操控，旧客户端的航班不悬停', () => {
  const loadout = (hover) => ({ perks: {}, buildings: [], kit: [], ...(hover ? { hover } : {}) })
  const idle = preparedRun(9, 0, loadout(START_HOVER))
  for (let i = 0; i < START_HOVER - 1; i++) advance(idle, false)
  // Still level, even after boarding the dragon floating in its way.
  assert.ok(hovering(idle) && idle.mounted)
  assert.equal(idle.y, 127)
  for (let i = 0; i < 6; i++) advance(idle, false)
  // The assist runs out: the dragon flies on its own handling again.
  assert.ok(!hovering(idle) && idle.y !== 127)
  // The first press hands control back at once, and the hover never returns.
  const tapped = preparedRun(9, 0, loadout(START_HOVER))
  for (let i = 0; i < 30; i++) advance(tapped, false)
  advance(tapped, true)
  assert.ok(!hovering(tapped) && tapped.y < 127)
  for (let i = 0; i < 20; i++) advance(tapped, false)
  assert.ok(!hovering(tapped) && tapped.y > 127)
  // A loadout without the assist, as issued to older clients, falls at once
  // and replays exactly as before.
  const legacy = preparedRun(9, 0, loadout())
  advance(legacy, false)
  assert.ok(legacy.y > 127)
  assert.equal(flightLoadout(fresh(), [], []).hover, undefined)
  assert.equal(flightLoadout(fresh(), [], [], START_HOVER).hover, START_HOVER)
  // It cannot be stretched beyond the limit by a forged loadout.
  assert.equal(preparedRun(9, 0, loadout(99999)).hoverUntil, START_HOVER)
})
test('符文精度、冲刺长度、彩泡碰撞使用穿戴值', () => {
  const trigger = (perks) => {
    const s = newRun(2, 'bike', 0, true, true, perks)
    Object.assign(s.gates[0], {
      x: PILOT_X + 4,
      y: 115,
      picked: false,
      broken: true,
      cache: { x: PILOT_X + 5, y: 77, guard: false, depth: 0, draw: 12, taken: 0 },
    })
    advance(s, false)
    return s
  }
  const base = trigger({}),
    gear = trigger({ aim: 4, rush: 30, loot: 14 })
  assert.deepEqual(base.hand, [1])
  assert.deepEqual(gear.hand, [2])
  assert.equal(base.hunt.bag.length, 0)
  assert.equal(gear.hunt.bag.length, 1)
  assert.equal(runeMeters(base, 6), 82)
  assert.equal(runeMeters(gear, 6), 107)
})
test('同地 1 到 10 级可直建或补差价，收益严格递增，限制跨图囤地和伪造报价', () => {
  const p = fresh()
  const build = (id, level, target = level + 1, quote = buildUnits(id, level, target)) =>
    changeInventory(p, { kind: 'build', id, level, target, quote }, 0)
  assert.equal(build(2004, 0, 1, 0), '无效地块')
  assert.equal(build(0, 0), '火花不足')
  assert.equal(build(8, 0, 10, 1), '地价已变化，请刷新')
  assert.equal(maxLevel, 10)
  p.units = buildUnits(8, 0, maxLevel)
  assert.equal(p.units, 25073400)
  for (let i = 0; i < maxLevel; i++) {
    assert.ok(yieldUnits[i] > (yieldUnits[i - 1] ?? 0))
    assert.equal(build(8, i), undefined)
  }
  assert.equal(build(8, 0), '建筑信息已变化')
  assert.equal(build(8, 10, 11, 0), '无效建筑等级')
  assert.equal(p.units, 0)
  const load = flightLoadout(p)
  load.perks.miles = 20
  creditProgress(p, 500, load)
  assert.equal(p.album.meters, 600)
  assert.equal(p.units, 0)
  assert.deepEqual(p.lots, [{ id: 8, level: 10, claimed: 0 }])
  p.units = 30000000
  assert.equal(build(7, 0), '每条航线限持 1 块')
  assert.equal(build(17, 0, 10), undefined)
  assert.equal(build(26, 0), '每人限持 2 块')
  const sale = { kind: 'sellLand', id: 8, level: 10, quote: 18055050 }
  assert.equal(changeInventory(p, { ...sale, quote: 1 }, 0), '估价或奖励已变化，请刷新')
  assert.equal(changeInventory(p, sale, 0), undefined)
  assert.equal(p.units, 22981650)
  assert.equal(changeInventory(p, sale, 0), '建筑信息已变化')
  assert.equal(build(26, 0), undefined)
})
test('地价随日均上升，估价拆分地价、建筑和未领收益，拒绝旧报价', () => {
  const p = fresh()
  p.units = 50000000
  const stats = { week: 350, visits: 20, units: 4000 }
  assert.equal(landValue(8), 22073400)
  assert.equal(landValue(8, stats.week), 38628500)
  assert.ok(landValue(8, 700) > 38628500)
  assert.ok(landValue(8, 35000000) <= 55183500)
  const order = { kind: 'build', id: 8, level: 0, target: 3, quote: 180000 }
  assert.equal(transactLand(p, order, stats), '地价已变化，请刷新')
  assert.equal(transactLand(p, { ...order, quote: 38748500 }, stats, 'abc'), undefined)
  assert.equal(p.units, 11251500)
  p.lots[0].claimed = 1700
  assert.deepEqual(resale(p.lots[0], stats), { land: 28971375, building: 60000, unclaimed: 2300, total: 29033675 })
})
test('按北京时间零点去重，空地保留客流，过路天数有界，过期访客收益保留', () => {
  const start = Date.parse('2026-12-20T23:59:59+08:00')
  const route = [
    { id: 1, level: 10, lease: 'lease', owner: 'a' },
    { id: 2, level: 3, owner: 'b', lease: 'other' },
  ]
  const passes = {}
  for (const t of [start, start + 1000, start + 2000, start + 9 * 86400000])
    recordPasses(passes, 'b', 0, route, 70, t)
  assert.equal(passes.p1.units, 11520)
  assert.equal(passes.p1.days.length, 1)
  assert.equal(passes.p0.units, 0)
  assert.deepEqual(passes.p0.days, passes.p1.days)
  assert.equal(passes.p2, undefined)
  assert.equal(passes.p3, undefined)
})
test('遍历全部可抽款式，固定款号没有碰撞，背景和持有者不改变编号', () => {
  const skins = (slot) => CARDS.filter((c) => c.slot === slot && c.tier !== 'N').map((c) => c.skin)
  const ids = new Set()
  for (const head of skins('head'))
    for (const body of skins('body')) for (const back of skins('back')) ids.add(setId({ head, body, back }))
  assert.equal(ids.size, 63 * 39 * 63)
  const key = 'lion/eclipse/sunwing'
  const id = albumSet(key).id
  assert.equal(id, '0O050E')
  assert.equal(setId({ ...albumSet(key).parts, scene: 'prism' }), id)
  const p = fresh()
  p.album.keys = ['duck/sprout/solar']
  p.units = 300000
  assert.equal(changeInventory(p, { kind: 'buy', key }, 0, undefined, [key]), undefined)
  assert.equal(albumSet(p.album.keys[1]).id, id)
})
test('三档回收、穿戴保护、去重、购回和免费包独立，公售款不能重抽', () => {
  for (const [tier, key] of Object.entries({
    R: 'duck/sprout/solar',
    SR: 'rhino/tide/prism',
    SSR: 'lion/eclipse/sunwing',
  })) {
    const p = fresh()
    p.album.keys.push(key)
    const act = (kind) => changeInventory(p, { kind, key }, 0)
    act('wear')
    assert.equal(act('sell'), '请先换下套装')
    p.album.worn = null
    assert.equal(act('sell'), undefined)
    assert.equal(p.units, tradeRates[tier].sell * 10000)
    assert.equal(act('sell'), '未获得该套装')
    assert.equal(act('wear'), '未获得该套装')
    assert.equal(act('buy'), '火花不足')
    assert.equal(availablePacks(p.album), 1)
    p.units = tradeRates[tier].buy * 10000
    assert.equal(act('buy'), undefined)
    assert.equal(p.units, 0)
    assert.equal(availablePacks(p.album), 1)
    assert.deepEqual(restoreAlbum(p.album), p.album)
  }
  const first = fresh().album,
    second = fresh().album
  openPacks(first, 1, () => 0)
  openPacks(second, 1, () => 0, first.keys)
  assert.notEqual(first.keys[0], second.keys[0])
})
test('窄屏回收二次确认、购买、重新载入和航站入口', () => {
  const g = simulate('douyin', {
    width: 568,
    stored: { units: 23000000, album: { keys: ['lion/eclipse/sunwing'] } },
  })
  g.tap('卡包')
  g.tap('套装')
  g.tap('回收 +2')
  g.tap('取消')
  assert.equal(g.writes, 0)
  g.tap('回收 +2')
  g.tap('确认回收')
  assert.equal(g.stored.units, 23020000)
  const h = simulate('douyin', { width: 568, stored: g.stored })
  h.tap('卡包')
  h.tap('商店')
  h.tap('30 购买')
  h.tap('确认购买')
  assert.equal(h.stored.units, 22720000)
  assert.ok(h.labels.has('#' + albumSet('lion/eclipse/sunwing').id))
  h.tap('穿戴')
  h.tap('航站')
  assert.ok(![...h.labels.keys()].some((s) => s.includes('–')))
  h.tapAt(73 + (331 * 8) / 166, 314)
  assert.ok(h.labels.has('480m'))
  h.tap('2207.34 建造')
  h.tap('确认建造')
  assert.deepEqual(h.stored.lots, [{ id: 8, level: 1, claimed: -1 }])
  assert.equal(h.stored.units, 646600)
  h.tap('升级')
  h.tap('10')
  assert.ok(h.labels.has('+0.384'))
  h.tap('取消')
  h.tap('卖地')
  h.tap('取消')
  assert.equal(h.stored.units, 646600)
  h.tap('卖地')
  h.tap('确认卖给系统')
  assert.equal(h.stored.units, 17201650)
  assert.deepEqual(h.stored.lots, [])
})
test('卖地报价变化只读刷新，重新确认按最新客流与待领收益成交', async () => {
  const profile = fresh()
  profile.lots = [{ id: 4, level: 10, claimed: 200 }]
  const { wx } = friendHost(profile, [])
  const calls = []
  const quotes = []
  let week = 0
  wx.request = ({ data, success }) => {
    calls.push(data.op)
    const reply = { now: 0, pilot: 'DEMO', token: 'demo', profile, version: 0 }
    const traffic = { visits: 2, units: 400, week }
    if (data.op === 'change') {
      quotes.push(data.change.quote)
      if (!week) {
        week = 350
        return success({ statusCode: 400, data: { error: '估价或奖励已变化，请刷新' } })
      }
      assert.equal(transactLand(profile, data.change, traffic), undefined)
    }
    reply.port = { buildings: profile.lots.map((l) => ({ ...l, owner: 'DEMO' })), stats: { 4: traffic } }
    success({ statusCode: 200, data: structuredClone(reply) })
  }
  const g = simulate('wechat', { width: 568, wx })
  const tap = async (label) => {
    g.tap(label)
    await new Promise((resolve) => setImmediate(resolve))
    g.step(0)
  }
  for (const label of ['微信登录', '没有，直接登录', '航站', '卖地', '确认卖给系统']) await tap(label)
  assert.deepEqual(calls, ['login', 'port', 'change', 'port'])
  assert.equal(profile.units, 0)
  assert.ok(g.labels.has('估价或奖励已变化，已刷新'))
  await tap('卖地')
  assert.ok(g.labels.has('地价  ×1.75'))
  await tap('确认卖给系统')
  assert.deepEqual(quotes, [30544550, 52327850])
  assert.equal(profile.units, quotes[1])
  assert.deepEqual(profile.lots, [])
})
test('微信双域模拟，自动取最稀有整套，隐私授权、排序、翻页、清除', async () => {
  const data = fresh()
  data.best[0] = 350
  data.rides = ['race', 'frost']
  data.album.keys = ['duck/sprout/solar', 'rhino/tide/prism', 'dragon/rally/sunwing', 'eclipse/sprout/solar']
  data.album.meters = 2200
  const style = showcase(data)
  assert.deepEqual(style.look, { head: 'dragon', body: 'rally', back: 'sunwing', scene: 'tide' })
  assert.equal(style.ride, 'frost')
  data.album.sold = [data.album.keys[2]]
  assert.equal(showcase(data).look.head, 'eclipse')
  assert.equal(readShowcase('bad'), undefined)
  assert.equal(readShowcase(JSON.stringify({ ...style, ride: 'invalid' })), undefined)
  const people = [7, 5, 2, 1, 9, 0].map((n) =>
    friend('飞行员' + n, 100 * n, data.album.keys[n % 4], n === 7 ? 'race' : 'frost', 'prism'),
  )
  const test = friendHost(data, [
    ...people,
    people[0],
    friend('非法', 2024, data.album.keys[0], 'invalid', 'tide'),
  ])
  const g = simulate('wechat', { wx: test.wx })
  const tap = async (s) => {
    g.tap(s)
    await new Promise((r) => setImmediate(r))
    g.step(0)
  }
  await tap('微信登录')
  await tap('没有，直接登录')
  await tap('航线榜')
  await tap('好友榜')
  assert.deepEqual(test.calls, ['login', 'leaderboard'])
  await tap('同意并加入')
  assert.deepEqual(test.calls.slice(2), ['write', 'read'])
  assert.deepEqual(JSON.parse(test.writes[0][0].value), showcase(data))
  assert.ok(test.labels.includes('霜蓝极光'))
  assert.ok(test.labels.includes('1 / 2  ·  5 人'))
  assert.ok(test.labels.indexOf('900 m') < test.labels.indexOf('700 m'))
  g.tapAt(180, 150)
  assert.ok(test.labels.includes('赤焰奔雷'))
  g.tapAt(180, 305)
  assert.ok(test.labels.includes('2 / 2  ·  5 人'))
  await tap('退出并清除')
  assert.equal(test.calls.at(-1), 'delete')
  assert.equal(test.labels.length, 0)
})
test('部件图鉴直达同款，回收筛选和重置', () => {
  const keys = ['hound/eclipse/sunwing', 'duck/sprout/solar']
  const g = simulate('douyin', { width: 568, stored: { album: { meters: 1500, keys, sold: keys } } })
  g.tap('卡包')
  g.tap('部件')
  g.tap('商店找同款')
  assert.ok(g.labels.has('星际猎犬 ×'))
  assert.ok(!g.labels.has('4 火花'))
  g.tap('星际猎犬 ×')
  assert.ok(g.labels.has('4 火花'))
  g.tap('我的回收')
  assert.ok(g.labels.has('全部款式'))
})
