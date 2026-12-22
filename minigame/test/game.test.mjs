import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { simulate } from './host.mjs'

import { edges, waitForButtons } from './route.mjs'

for (const target of ['wechat', 'douyin']) {
  test(target + ' · 独立小游戏目录只包含本地资源', () => {
    const base = new URL('../dist/' + target + '/', import.meta.url)
    const read = (file) => readFileSync(new URL(file, base), 'utf8')
    assert.equal(JSON.parse(read('game.json')).deviceOrientation, 'landscape')
    assert.equal(JSON.parse(read('project.config.json')).compileType, 'game')
    if (target === 'douyin') assert.equal(JSON.parse(read('project.tt.json')).compileType, 'game')
    const js = read('game.js')
    const endpoint = 'https://www.egohex.com/api/minigame/wechat'
    assert.equal(js.includes(endpoint), target === 'wechat')
    assert.doesNotMatch(
      js.replaceAll(endpoint, ''),
      /https?:\/\/|\beval\(|\brequire\(|WECHAT_MINIGAME_SECRET|session_key/,
    )
    assert.equal(readdirSync(new URL('audio/', base)).length, 7)
  })
  test(target + ' · 两个撤离门、丢帧、重复点按、重新载入和展柜', () => {
    const game = simulate(target)
    if (target === 'wechat') game.tap('本机试玩')
    game.tap('起飞')
    let down = false,
      tick = 0
    // Vary frame length while preserving input timestamps.
    for (const end of [527, 1249]) {
      while (tick < end) {
        if (edges.includes(tick)) game.touch((down = !down))
        const next = Math.min(end, edges.find((e) => e > tick) ?? end, tick + 6)
        game.step(((next - tick) * 1000) / 60)
        tick = next
      }
      assert.ok(game.labels.has('撤离？'))
      assert.equal(game.writes, 0)
      game.tap('撤离') // Block the old flight touch as the panel opens.
      waitForButtons(game)
      assert.equal(game.writes, 0)
      if (end === 527) {
        assert.ok(game.labels.has('113 m'))
        game.tap('继续飞')
      }
    }
    assert.ok(game.labels.has('293 m'))
    game.events.onHide()
    game.events.onShow()
    game.tap('撤离')
    game.touch(true, 470, 258)
    game.step()
    assert.equal(game.writes, 1)
    assert.deepEqual(game.stored.vault.stock, { compass: 3, bell: 1, cog: 1 })
    assert.equal(game.stored.units, 8344)
    assert.equal(game.stored.flights, 1)
    assert.deepEqual(game.stored.best, [293, 0, 0, 0])
    assert.ok(game.audio.includes('audio/coin.wav'))
    const next = simulate(target, { stored: game.stored })
    if (target === 'wechat') next.tap('本机试玩')
    assert.ok(next.labels.has('293 m'))
    next.tap('展柜')
    next.tap('×3')
    next.tap('展出')
    assert.deepEqual(next.stored.vault.shelf, ['compass'])
    next.tap('卖出 +0.18')
    assert.equal(next.stored.vault.stock.compass, 2)
    assert.equal(next.stored.units, 10144)
    next.tapAt(37, 28)
    next.tap('换装')
    next.tap('醒狮贺岁')
    next.tap('1 解锁')
    assert.equal(next.stored.equipped, 1)
    assert.equal(next.stored.units, 144)
    next.tapAt(535, 273)
    assert.equal(next.stored.units, 144)
  })
  test(target + ' · 四张地图、静音、切后台、放弃与坠毁', () => {
    const game = simulate(target, {
      width: 568,
      seed: 4,
      stored: { vault: { stock: { fake: 1 } }, best: [-3] },
    })
    if (target === 'wechat') game.tap('本机试玩')
    game.tapAt(164, 28)
    assert.equal(game.stored.sound, false)
    const played = game.audio.length
    for (const map of ['极光雪夜', '霓虹港口', '赤月火山', '浮空原野']) {
      game.tapAt(517, 127)
      assert.ok(game.labels.has(map))
      game.tapAt(420, 225)
      game.tap('起飞')
      game.touch(true)
      game.step(110)
      game.events.onHide()
      assert.equal(game.running, false)
      game.events.onShow()
      game.events.onShow()
      assert.ok(game.labels.has('暂停'))
      game.tap('继续飞')
      game.tapAt(28, 25)
      game.tap('放弃')
    }
    assert.equal(game.stored.flights, 0)
    assert.equal(game.audio.length, played)
    game.tap('起飞')
    for (let i = 0; i < 500 && !game.labels.has('飞行结束'); i++) game.step(100)
    assert.ok(game.labels.has('飞行结束'))
    assert.ok(game.stored.units > 0)
    assert.deepEqual(game.stored.vault.stock, {})
    assert.equal(game.stored.flights, 1)
    waitForButtons(game)
    game.tap('再来')
    assert.ok(game.labels.has('0 m'))
  })
}
test('竖屏启动反算触点，切到横屏时自动暂停', () => {
  const game = simulate('douyin', { width: 360, height: 780, ratio: 2 })
  game.touch(true, 68, 602)
  game.step(50)
  assert.ok(game.labels.has('0 m'))
  game.resize(780, 360)
  assert.ok(game.labels.has('暂停'))
  game.tap('继续飞')
  game.touch(true)
  game.events.onTouchCancel({ changedTouches: [{ identifier: 1 }] })
  game.step()
  assert.ok(game.labels.has('0 m'))
})
