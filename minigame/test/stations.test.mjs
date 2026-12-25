import assert from 'node:assert/strict'
import test from 'node:test'
import { simulate } from './host.mjs'
import { friend, friendHost } from './friend-host.mjs'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'
const hooks = loadServerModules()
const { activeRide, fresh, changeInventory, normalizeProfile } = await import('../../src/lib/miniGame.ts')
const { albumSet, availablePacks } = await import('../../src/lib/miniAlbum.ts')
const {
  positions,
  plotId,
  plotIndex,
  validPlot,
  position,
  trackOf,
  landValue,
  pageOf,
  maxLevel,
  pilotName,
  buildUnits,
  offlineYield,
  offlinePending,
  collectOffline,
  restoreLots,
} = await import('../../src/lib/miniPort.ts')
const { readShowcase, showcase } = await import('../src/showcase.ts')
const { recordPasses } = await import('../../server/minigame/ports.ts')
hooks.deregister()

test('四条航线各 501 个位置，旧档地块编号、图纸、地价及客流不变', () => {
  const seen = new Set()
  for (let track = 0; track < 4; track++) {
    assert.equal(positions.length, 501)
    assert.equal(positions[0][0], 0)
    assert.equal(positions.at(-1)[0], 10000)
    let distance = -1,
      price = Infinity
    positions.forEach(([meters], index) => {
      const id = plotId(track, index)
      assert.ok(validPlot(id) && !seen.has(id))
      seen.add(id)
      assert.equal(trackOf(id), track)
      assert.equal(plotIndex(id), index)
      assert.equal(pageOf(id), Math.floor(index / 3))
      assert.equal(position(id)[0], meters)
      assert.ok(meters > distance && landValue(id) <= price && landValue(id) > 0)
      distance = meters
      price = landValue(id)
    })
    const old = [20, 42, 68, 105, 150, 205, 275, 365, 480]
    old.forEach((m, i) => assert.equal(position(9 * track + i)[0], m))
    assert.equal(landValue(9 * track + 8), 22073400)
  }
  assert.equal(seen.size, 2004)
  const passes = {},
    first = plotId(3, 0),
    last = plotId(3, 500)
  const route = [first, last].map((id) => ({ id, owner: 'A', level: 10, lease: 'v' }))
  recordPasses(passes, 'B', 3, route, 0, 100)
  assert.deepEqual(passes, {})
  recordPasses(passes, 'B', 3, route, 9999, 200)
  assert.equal(passes['p' + first].units, 3840)
  assert.equal(passes['p' + last], undefined)
  recordPasses(passes, 'B', 3, route, 10000, 300)
  assert.equal(Object.keys(passes).length, 501)
  assert.equal(passes['p' + first].units, 3840)
  assert.equal(passes['p' + last].units, 3840)
})
test('换装只列持有款，旧购入款迁移后不重复发放，不透支开包进度', () => {
  const p = fresh()
  p.units = 1000000
  p.outfits = [0, 1, 1]
  p.equipped = 1
  normalizeProfile(p)
  const key = 'lion/lion/lion'
  assert.deepEqual(p.album.keys, [key])
  assert.equal(p.album.worn, key)
  assert.equal(availablePacks(p.album), 2)
  const act = (change) => changeInventory(p, change, 0)
  assert.match(act({ kind: 'outfit', index: 2 }), /开包/)
  assert.equal(p.units, 1000000)
  const g = simulate('douyin', { stored: p })
  g.tap('换装')
  assert.ok(g.labels.has('#' + albumSet(key).id))
  assert.ok(!g.labels.has('醒狮贺岁'))
  g.tap('换下')
  g.tap('回收 +' + { R: 0.16, SR: 0.6, SSR: 2 }[albumSet(key).tier])
  g.tap('确认回收')
  const next = simulate('douyin', { stored: g.stored })
  next.tap('换装')
  assert.ok(next.labels.has('还没有套装'))
  assert.ok(!next.labels.has('#' + albumSet(key).id))
  assert.equal(availablePacks(g.stored.album), 2)
})
test('龙骑按类型选皮肤，未拥有不能穿，切换、重启与恢复基础款相互独立', () => {
  const p = fresh()
  p.units = 400000
  p.rides = ['jade']
  assert.equal(changeInventory(p, { kind: 'ride', id: 'race' }, 0), '未拥有该皮肤')
  const g = simulate('douyin', { width: 568, stored: p })
  g.tap('龙骑')
  assert.ok(g.labels.has('青玉游龙'))
  g.tap('迅雷龙')
  assert.ok(!g.labels.has('青玉游龙'))
  g.tap('赤焰奔雷')
  g.tap('36 购买并装备')
  assert.equal(g.stored.units, 40000)
  assert.equal(activeRide(g.stored, 'bike').id, 'race')
  assert.equal(activeRide(g.stored, 'drake').id, 'jade')
  const next = simulate('douyin', { stored: g.stored })
  next.tap('龙骑')
  next.tap('迅雷龙')
  assert.ok(next.labels.has('已装备'))
  next.tap('霆光迅龙')
  next.tap('装备')
  assert.equal(activeRide(next.stored, 'bike').id, 'pulse')
  assert.equal(next.stored.units, 40000)
  assert.equal(activeRide(next.stored, 'drake').id, 'jade')
})
test('本机试玩航站按等级发固定收益，不依赖访客数量且不限持有数量', () => {
  const day = 86400000
  const ids = [plotId(0, 0), plotId(0, 1), plotId(0, 2)]
  const lots = ids.map((id, i) => ({ id, level: i ? 10 : 1, claimed: -1 }))
  const expected = offlineYield(1) + 2 * offlineYield(10)
  assert.equal(offlinePending(lots, 0, day), expected)
  assert.equal(restoreLots(lots, false).length, 3)
  assert.equal(restoreLots(lots, false)[0].claimed, -1)
  assert.equal(restoreLots(lots).length, 1)
  assert.equal(collectOffline(lots, 0, day), expected)
  assert.equal(offlinePending(lots, 0, day), 0)
  assert.equal(offlinePending(lots, 0, day * 2), expected)
  const p = fresh()
  p.units = 300000000
  for (const id of ids) {
    const error = changeInventory(
      p,
      { kind: 'build', id, level: 0, target: 1, quote: buildUnits(id, 0, 1) },
      0,
      undefined,
      undefined,
      true,
    )
    assert.equal(error, undefined)
  }
  assert.equal(p.lots.length, 3)
  assert.equal(changeInventory(p, { kind: 'build', id: plotId(0, 3), level: 0, target: 1, quote: buildUnits(plotId(0, 3), 0, 1) }, 0), '每条航线限持 1 块')
})
test('航站拖动到底、建造、改名、回到我的航站，远端所有权随本地存档恢复', () => {
  const g = simulate('douyin', { width: 568, stored: { units: 10000 } })
  g.tap('航站')
  g.touch(true, 73, 314)
  g.events.onTouchMove({ changedTouches: [{ identifier: 1, pageX: 404, pageY: 314 }] })
  g.touch(false)
  g.step(0)
  assert.ok(g.labels.has('9960m') && g.labels.has('9980m'))
  g.tapAt(463, 260)
  g.tap('确认建造')
  assert.equal(g.stored.lots[0].id, plotId(0, 500))
  assert.equal(g.stored.units, 0)
  g.tap('本机玩家 · 改名')
  g.tapAt(257, 150)
  g.tap('保存')
  const name = pilotName('本机', g.stored.callsign)
  assert.ok(g.labels.has(name))
  g.tap('0m')
  assert.ok(!g.labels.has('卖地'))
  g.tap('我的航站')
  assert.ok(g.labels.has('卖地'))
  const h = simulate('douyin', { stored: g.stored })
  h.tap('航站')
  assert.ok(h.labels.has('卖地') && h.labels.has(name))
})
test('好友榜仅传楼型与等级，兼容无航站的旧展示，拒绝无效图纸', async () => {
  const p = fresh()
  p.lots = [
    { id: 8, level: 7, lease: 'private', claimed: 500 },
    { id: 17, level: 10, claimed: 12 },
  ]
  const style = showcase(p)
  assert.deepEqual(style.stations, [
    { id: 17, level: 10 },
    { id: 8, level: 7 },
  ])
  assert.doesNotMatch(JSON.stringify(style), /lease|private|claimed/)
  const read = (stations) => readShowcase(JSON.stringify({ ...style, stations }))
  assert.ok(read(undefined))
  assert.equal(read([{ id: 2004, level: 1 }]), undefined)
  assert.equal(read([{ id: 8, level: maxLevel + 1 }]), undefined)
  const f = friend('飞行员', 913, 'lion/lion/lion', 'frost', 'prism')
  const entry = f.KVDataList[0]
  entry.value = JSON.stringify({ ...JSON.parse(entry.value), stations: style.stations })
  const board = friendHost(p, [f])
  const g = simulate('wechat', { wx: board.wx })
  for (const name of ['微信登录', '没有，直接登录', '航线榜', '好友榜', '同意并加入']) {
    g.tap(name)
    await new Promise((r) => setImmediate(r))
    g.step(0)
  }
  assert.ok(board.labels.includes('Lv.10') && board.labels.includes('Lv.7'))
})
