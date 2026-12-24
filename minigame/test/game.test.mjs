import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { effects } from '../sounds.mjs'
import { simulate } from './host.mjs'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'
const hooks = loadServerModules()
const { CARDS } = await import('../../src/lib/jetCards.ts')
hooks.deregister()
const cardNames = Object.values(CARDS).map((c) => c.name)

import { edges, flyRogue, rogue, seenTips, waitForButtons, waitForCard } from './route.mjs'

for (const target of ['wechat', 'douyin']) {
  test(target + ' · 独立小游戏目录只包含本地资源', () => {
    const base = new URL('../dist/' + target + '/', import.meta.url)
    const read = (file) => readFileSync(new URL(file, base), 'utf8')
    assert.equal(JSON.parse(read('game.json')).deviceOrientation, 'landscape')
    assert.equal(JSON.parse(read('project.config.json')).compileType, 'game')
    if (target === 'douyin') assert.equal(JSON.parse(read('project.tt.json')).compileType, 'game')
    const js = read('game.js')
    const endpoint = 'https://www.egohex.com/api/minigame/' + target
    const online =
      target === 'wechat' ||
      !!JSON.parse(read('project.config.json')).appid ||
      process.env.DOUYIN_ONLINE === '1'
    assert.equal(js.includes(endpoint), online)
    if (target === 'douyin') {
      assert.doesNotMatch(js, /微信|wx\.login|wx\.request|jetShowcase1/)
      assert.deepEqual(JSON.parse(read('project.tt.json')), JSON.parse(read('project.config.json')))
    }
    assert.doesNotMatch(
      js.replaceAll(endpoint, ''),
      /https?:\/\/|\beval\(|\brequire\(|WECHAT_MINIGAME_SECRET|DOUYIN_MINIGAME_SECRET|session_key/,
    )
    assert.deepEqual(
      readdirSync(new URL('audio/', base)).sort(),
      ['flight.mp3', ...effects.map((f) => f + '.wav')].sort(),
    )
  })
  test(target + ' · 两个撤离门、卡牌、丢帧、重复点按、重新载入和展柜', () => {
    const game = simulate(target, { stored: { kit: { stock: { boost: 1 }, packed: ['boost'] }, tips: seenTips } })
    if (target === 'wechat') game.tap('本机试玩')
    game.tap('起飞')
    // Vary frame length while preserving input timestamps. A card offer pauses the flight.
    let tick = 0
    for (const [end, meters] of rogue.gates) {
      flyRogue(game, tick, end)
      tick = end
      assert.ok(game.labels.has('撤离？'))
      assert.ok(game.labels.has(meters + ' m'))
      assert.equal(game.writes, 1)
      game.tap('撤离') // Block the old flight touch as the panel opens.
      waitForButtons(game)
      assert.equal(game.writes, 1)
      if (end === rogue.gates[0][0]) game.tap('继续飞')
    }
    assert.ok(game.labels.has('撤离估价  0.196 火花'))
    game.events.onHide()
    game.events.onShow()
    game.tap('撤离')
    game.touch(true, 470, 258)
    game.step()
    assert.equal(game.writes, 2)
    assert.deepEqual(game.stored.vault.stock, { anchor: 1, crest2: 1 })
    // Distance and coins at the 40% payout ratio, plus the flight's spark chest.
    assert.equal(game.stored.units, 4147 + 4000)
    assert.equal(game.stored.flights, 1)
    assert.deepEqual(game.stored.best, [444, 0, 0, 0])
    assert.ok(game.audio.includes('audio/coin.wav'))
    const next = simulate(target, { stored: game.stored })
    if (target === 'wechat') next.tap('本机试玩')
    assert.ok(next.labels.has('444 m'))
    next.tap('展柜')
    next.tap('一键展出')
    assert.deepEqual(next.stored.vault.shelf, ['crest2', 'anchor'])
    next.tapAt(37, 28)
    next.tap('换装')
    assert.ok(next.labels.has('还没有套装'))
    assert.ok(!next.labels.has('醒狮贺岁'))
    next.tap('去开包')
    next.tap('开一包')
    next.tap('轻触跳过')
    next.tap('穿戴')
    assert.equal(next.stored.album.worn, next.stored.album.keys[0])
    next.tap('换装')
    next.tap('换下')
    assert.equal(next.stored.album.worn, null)
  })
  test(target + ' · 四张地图、静音、切后台、放弃与坠毁', () => {
    const game = simulate(target, {
      width: 568,
      seed: 4,
      stored: {
        music: false,
        album: { keys: ['lion/eclipse/sunwing'], worn: 'lion/eclipse/sunwing' },
        vault: { stock: { fake: 1 } },
        best: [-3],
        tips: seenTips,
      },
    })
    if (target === 'wechat') game.tap('本机试玩')
    game.tapAt(164, 28)
    assert.equal(game.stored.sound, false)
    const played = game.audio.length
    for (const map of ['极光雪夜', '霓虹港口', '赤月火山', '浮空原野']) {
      game.tapAt(517, 127)
      assert.ok(game.labels.has(map))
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
    for (let i = 0; i < 500 && !game.labels.has('飞行结束'); i++) {
      game.step(100)
      const card = cardNames.find((name) => game.labels.has(name))
      if (game.labels.has('选择一张卡牌') && card) {
        waitForCard(game)
        game.tap(card)
      }
    }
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

test('双端本地像素字体、计分字体和授权文件齐全，离线预览无需外部字库', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url))
  for (const name of ['EgoPixel', 'JetScore']) {
    const source = read('../assets/' + name + '.ttf')
    assert.equal(source.readUInt32BE(0), 0x10000)
    for (const platform of ['wechat', 'douyin']) {
      assert.deepEqual(read('../dist/' + platform + '/fonts/' + name + '.ttf'), source)
      assert.deepEqual(
        read('../dist/' + platform + '/fonts/OFL.txt'),
        read('../../public/licenses/fusion-pixel.txt'),
      )
    }
    assert.ok(read('../dist/play.html').includes(source.toString('base64')))
  }
})

test('微信不支持本地字体时仍能进入游戏并操作', () => {
  const attempted = []
  const g = simulate('wechat', {
    width: 568,
    wx: {
      loadFont(path) {
        attempted.push(path)
        throw new Error('unsupported')
      },
    },
  })
  assert.deepEqual(attempted, ['fonts/EgoPixel.ttf', 'fonts/JetScore.ttf'])
  g.tap('本机试玩')
  g.tap('起飞')
  assert.ok(g.labels.has('0 m') && g.labels.has('0.0000'))
})

test('计分板的四位火花和里程使用独立数字字形，长余额保持在原区域内', () => {
  for (const target of ['wechat', 'douyin']) {
    const g = simulate(target, { width: 568, stored: { units: 1234567890001 } })
    if (target === 'wechat') g.tap('本机试玩')
    const c = g.screen.getContext('2d'),
      original = c.fillText.bind(c)
    const labels = new Map()
    c.fillText = (s, x, y) => {
      const t = c.getTransform()
      labels.set(s, { font: c.font, width: c.measureText(s).width * t.a, skew: t.c })
      original(s, x, y)
    }
    g.step(0)
    assert.ok(labels.get('123456789.0001').width <= 75.01)
    assert.match(labels.get('起飞').font, /EgoPixel/)
    g.tap('起飞')
    for (const text of ['0 m', '0.0000']) {
      assert.match(labels.get(text).font, /JetScore/)
      assert.ok(labels.get(text).skew < 0)
    }
  }
})

test('吃到金币时火花数字短暂放大提亮，恢复后仍显示四位小数', () => {
  const g = simulate('douyin', { width: 568, stored: { kit: { stock: { boost: 1 }, packed: ['boost'] }, tips: seenTips } })
  const c = g.screen.getContext('2d')
  const draw = c.fillText.bind(c)
  let score
  c.fillText = (text, x, y) => {
    if (/^\d+\.\d{4}$/.test(text)) {
      score = {
        size: parseFloat(c.font),
        tint: c.fillStyle,
        width: c.measureText(text).width * c.getTransform().a,
      }
    }
    draw(text, x, y)
  }
  g.tap('起飞')
  const base = score
  let down = false,
    picked = false
  for (let tick = 0; tick < 220; tick++) {
    if (edges.includes(tick)) g.touch((down = !down))
    score = undefined
    g.step()
    assert.ok(score && score.width <= 76.01)
    if (score.size > base.size && score.tint !== base.tint) picked = true
    if (picked && score.size === base.size && score.tint === base.tint) return
  }
  assert.fail('计分数字未完成拾取动效')
})
