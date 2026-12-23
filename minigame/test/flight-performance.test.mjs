import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'
import { simulate } from './host.mjs'
import { edges } from './route.mjs'

const hooks = loadServerModules()
const { RIDES } = await import('../../src/lib/jetMounts.ts')
const { mountFrame, paintMount, SADDLE_Y, NOSE, dragonWidth, MH } = await import(
  '../../src/components/star-beast/mountArt.ts'
)
const { plumeBrush } = await import('../../src/components/star-beast/plumeBrush.ts')
const { JETS } = await import('../../src/components/star-beast/jets.ts')
const { ENGINES } = await import('../../src/components/star-beast/jetEngines.ts')
const { flightPlume } = await import('../src/flightPlume.ts')
const { station, stationSprites } = await import('../src/station.ts')
hooks.deregister()

const factory = () => createCanvas(1, 1)
test('龙骑首次生成和命中缓存均与逐像素绘制一致', () => {
  for (const ride of RIDES) {
    const width = dragonWidth(ride)
    const canvas = createCanvas(width, MH)
    const ctx = canvas.getContext('2d')
    ctx.translate(width - NOSE, SADDLE_Y)
    for (const t of [0, 17, 35, 17]) {
      ctx.clearRect(NOSE - width, -SADDLE_Y, width, MH)
      const args = [ride, t, t === 17, t === 35, factory]
      paintMount(ctx, ...args)
      assert.ok(canvas.data().equals(mountFrame(...args).data()), ride.id + ' ' + t)
    }
  }
})

test('64 款尾焰复用像素缓冲，兼容不支持 ImageData 的客户端', () => {
  const a = createCanvas(128, 180),
    b = createCanvas(128, 180)
  const normal = a.getContext('2d'),
    compat = b.getContext('2d')
  const fallback = () => {
    const c = factory()
    c.getContext('2d').createImageData = undefined
    return c
  }
  let uploads = 0
  const buffered = () => {
    const c = factory()
    const brush = c.getContext('2d')
    const put = brush.putImageData.bind(brush)
    brush.putImageData = (...args) => {
      uploads++
      put(...args)
    }
    return c
  }
  for (const id of Object.keys(JETS)) {
    const fast = plumeBrush(id, buffered),
      old = plumeBrush(id, fallback)
    for (const [i, fuel] of [0.1, 1, 1.18].entries()) {
      const args = [i * 19, fuel, 0.13, 2.14]
      normal.clearRect(0, 0, 128, 180)
      compat.clearRect(0, 0, 128, 180)
      fast(normal, ...args)
      old(compat, ...args)
      assert.ok(a.data().equals(b.data()), id + ' ' + fuel)
      const n = uploads
      fast(normal, ...args)
      assert.equal(uploads, n)
    }
  }
  assert.equal(uploads, Object.keys(JETS).length * 3)
})
test('全系飞行尾焰预热后不再写像素，满推力每个缓存姿态仍与原画相同', () => {
  const target = createCanvas(128, 180)
  const compare = createCanvas(128, 180)
  const ctx = target.getContext('2d')
  const ref = compare.getContext('2d')
  for (const skin of Object.keys(JETS)) {
    let sheets = 0, strokes = 0
    const cached = flightPlume(skin, () => {
      sheets++
      const canvas = factory()
      const pen = canvas.getContext('2d')
      pen.putImageData = () => assert.fail('飞行尾焰不应逐帧上传像素')
      const fill = pen.fill.bind(pen)
      pen.fill = (...args) => {
        strokes++
        fill(...args)
      }
      return canvas
    })
    const original = plumeBrush(skin, factory)
    const period = ENGINES[skin].beat + 25
    // Immediate takeoff before the lobby finishes warming the cache.
    cached.draw(ctx, 2, 0.1, -0.03)
    for (let i = 0; i < period; i++) cached.warm()
    const painted = strokes
    for (let t = 0; t < period; t += 2) {
      ctx.clearRect(0, 0, 128, 180)
      ref.clearRect(0, 0, 128, 180)
      cached.draw(ctx, t, 1, 0.05)
      original(ref, t, 1, 0.05, 2.14)
      assert.ok(target.data().equals(compare.data()), skin + ' ' + t)
      cached.draw(ctx, t + period, 1.18, 0.13)
    }
    assert.equal(sheets, 1)
    assert.equal(strokes, painted)
  }
})

test('三个航站类型与各等级复用同一画布，灯光仍然运动', () => {
  let count = 0
  const cached = stationSprites(() => {
    count++
    return factory()
  })
  const a = createCanvas(120, 120),
    b = createCanvas(120, 120)
  const ctx = a.getContext('2d'),
    ref = b.getContext('2d')
  for (const t of [0, 1047])
    for (let i = 0; i < 3; i++)
      for (let level = 1; level <= 10; level++) {
        ctx.clearRect(0, 0, 120, 120)
        ref.clearRect(0, 0, 120, 120)
        cached(ctx, i, 60, 70, 1, t, level)
        station(ref, i, 60, 70, 1, t, level)
        assert.ok(a.data().equals(b.data()), [i, level, t].join('/'))
      }
  assert.equal(count, 1)
})
for (const target of ['wechat', 'douyin']) {
  test(target + ' · 掉帧时按下松开仍按原时刻生效，连续操作到达同一撤离门', () => {
    const g = simulate(target, { stored: { kit: { stock: { boost: 1 }, packed: ['boost'] } } })
    if (target === 'wechat') g.tap('本机试玩')
    g.tap('起飞')
    let down = false
    for (let tick = 0; tick < 527; tick++) {
      if (edges.includes(tick)) g.touch((down = !down))
      // Multiple complete presses can occur between two display callbacks.
      if (tick % 6 === 5 || tick === 526) g.step(1000 / 60)
      else g.elapse(1000 / 60)
    }
    assert.ok(g.labels.has('撤离？'))
    assert.ok(g.labels.has('113 m'))
    assert.equal(g.writes, 1)
  })
}

test('高分屏直接绘制赛道，避免整屏中间画布，常规飞行控制绘图调用数', () => {
  const key = 'crane/crane/crane'
  const g = simulate('wechat', {
    width: 844,
    height: 390,
    ratio: 3,
    stored: { album: { keys: [key], worn: key } },
  })
  g.tap('本机试玩')
  g.tap('起飞')
  g.touch(true)
  const c = g.screen.getContext('2d')
  let count = 0
  for (const method of ['fillRect', 'drawImage', 'rect', 'fill', 'fillText', 'strokeText', 'measureText']) {
    const original = c[method].bind(c)
    c[method] = (...args) => {
      if (method === 'drawImage') assert.ok(args[0].height <= 600, '避免全景中间画布')
      count++
      return original(...args)
    }
  }
  for (let i = 0; i < 20; i++) {
    count = 0
    g.step()
    assert.ok(count < 1200, 'draw calls ' + count)
  }
  assert.ok(g.screen.width <= 1600)
  assert.equal(g.screen.height, 720)
})

test('高分屏只在持续掉帧时降低内部分辨率，触控和暂停仍生效，离开后恢复', () => {
  const g = simulate('wechat', { width: 780, height: 360, ratio: 3 })
  g.tap('本机试玩')
  g.tap('起飞')
  g.step(80)
  for (let i = 1; i < 16; i++) g.step()
  assert.equal(g.screen.height, 720)
  for (let i = 0; i < 16; i++) {
    g.elapse(16)
    g.touch(i % 2 === 0)
    g.step(17)
  }
  assert.equal(g.screen.height, 540)
  g.tapAt(28, 25)
  assert.ok(g.labels.has('暂停'))
  g.tap('继续飞')
  assert.equal(g.screen.height, 540)
  g.tapAt(28, 25)
  g.tap('放弃')
  assert.equal(g.screen.height, 720)
  assert.ok(g.labels.has('起飞'))
})
