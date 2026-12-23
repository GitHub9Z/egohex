import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { simulate } from './host.mjs'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'

const hooks = loadServerModules()
const { fresh, changeInventory, equippedLook, chestBonus } = await import('../../src/lib/miniGame.ts')
const { albumSet, availablePacks, restoreAlbum } = await import('../../src/lib/miniAlbum.ts')
const { runePrecision, RUNE_RUSH } = await import('../../src/lib/jetRun.ts')
hooks.deregister()

test('首包和里程奖励断点、非法指令、免费十连和个人套装去重', () => {
  const p = fresh()
  p.units = 54321
  const perform = (change) => changeInventory(p, change, 9, () => 0)
  const claim = (count) => perform({ kind: 'open', count })
  assert.equal(availablePacks(p.album), 1)
  for (const n of [0, false, 2, '1', 11, 100000]) assert.equal(claim(n), '无效数量')
  assert.equal(claim(1), undefined)
  assert.equal(p.rides.length, 1)
  assert.equal(claim(1), '可开卡包不足')
  assert.equal(perform({ kind: 'wear', key: 'lion/lion/lion' }), '未获得该套装')
  assert.equal(perform({ kind: 'trade' }), '无效操作')
  p.album.meters = 1999
  assert.equal(claim(10), '可开卡包不足')
  p.album.meters++
  assert.equal(claim(10), undefined)
  assert.equal(p.units, 54321)
  assert.equal(new Set(p.album.keys).size, 11)
  assert.equal(p.album.keys.length, 11)
  assert.equal(new Set(p.rides).size, 11)
  assert.equal(availablePacks(p.album), 0)
  const key = p.album.keys[4]
  assert.equal(perform({ kind: 'wear', key }), undefined)
  assert.equal(perform({ kind: 'scene', index: 7 }), '背景尚未解锁')
  assert.equal(perform({ kind: 'scene', index: 3 }), undefined)
  assert.deepEqual(equippedLook(p), { ...albumSet(key).parts, scene: 'tide' })
  assert.deepEqual(restoreAlbum(p.album), p.album)
  assert.equal(perform({ kind: 'outfit', index: 0 }), undefined)
  assert.equal(p.album.worn, null)
  assert.equal(perform({ kind: 'scene', index: -1 }), undefined)
  assert.equal(p.album.scene, null)
})
test('每一档按主站概率，套装以最高部位定级，背景不参与', () => {
  const tally = { R: 0, SR: 0, SSR: 0 }
  for (let n = 0; n < 100; n++) {
    const p = fresh()
    changeInventory(p, { kind: 'open', count: 1 }, 0, (max) => (max === 100 ? n : max - 1))
    const item = albumSet(p.album.keys[0])
    assert.match(item.id, /^[0-9A-Z]{6}$/)
    assert.deepEqual(Object.keys(item.parts), ['head', 'body', 'back'])
    tally[item.tier]++
  }
  assert.deepEqual(tally, { R: 85, SR: 13, SSR: 2 })
})
test('符文由命中位置决定，宝箱取决于距离，产物不含主站牌型及转盘', () => {
  assert.deepEqual([0, 9, -9, 10, 19, -20, 25].map(runePrecision), [2, 2, 2, 1, 1, 0, 0])
  assert.deepEqual([RUNE_RUSH[0], RUNE_RUSH[6]], [12, 82])
  assert.deepEqual([0, 499, 500, 1200, 1500, 2000, 5000].map(chestBonus), [0.4, 0.4, 0.8, 1.2, 1.6, 2, 2])
  for (const platform of ['wechat', 'douyin']) {
    const js = readFileSync(new URL('../dist/' + platform + '/game.js', import.meta.url), 'utf8')
    assert.doesNotMatch(js, /♠|♣|♥|♦|顺金|金花|豹子|对子|老虎机|交易市场|requestPayment|requestMidas/)
  }
})
test('手指横划可撕开，松手取消，揭晓、穿戴和旧档重启', () => {
  const g = simulate('wechat', { stored: { units: 12345, equipped: 1, outfits: [0, 1] } })
  g.tap('本机试玩')
  g.tap('卡包')
  const move = (x) => g.events.onTouchMove({ changedTouches: [{ identifier: 1, clientX: x, clientY: 160 }] })
  g.touch(true, 144, 160)
  move(181)
  g.touch(false)
  assert.equal(g.writes, 0)
  g.touch(true, 144, 160)
  move(250)
  move(272)
  g.touch(false)
  g.step()
  assert.equal(g.writes, 1)
  assert.equal(g.stored.album.keys.length, 2)
  assert.equal(g.stored.album.keys[0], 'lion/lion/lion')
  assert.equal(g.stored.album.shopCount, 1)
  g.tap('轻触跳过')
  g.tap('穿戴')
  assert.equal(g.stored.units, 12345)
  assert.equal(g.stored.album.worn, g.stored.album.keys[1])
  assert.deepEqual(g.stored.outfits, [0])
  const next = simulate('wechat', { stored: g.stored })
  next.tap('本机试玩')
  next.tap('卡包')
  assert.ok(next.labels.has('去飞行'))
  next.tap('套装')
  assert.ok(next.labels.has('穿戴中'))
  next.tap('背景')
  next.tap('萤火森林')
  assert.ok(next.labels.has('再飞 300 m'))
  next.tap('部件')
  assert.ok([...next.labels.keys()].some((s) => s.includes('初始概率')))
})
test('窄屏十连结果可点击，场景可单独装备', () => {
  const g = simulate('douyin', { width: 568, stored: { album: { meters: 2100 } } })
  g.tap('卡包')
  g.tap('开十包')
  g.tap('轻触跳过')
  assert.equal(g.stored.album.keys.length, 10)
  g.tap('#' + albumSet(g.stored.album.keys[3]).id)
  assert.ok(g.labels.has('穿戴'))
  g.tap('背景')
  g.tap('萤火森林')
  g.tap('设为背景')
  assert.equal(g.stored.album.scene, 'sprout')
  assert.equal(g.stored.album.keys.length, 10)
})
