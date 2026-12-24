import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'
import { simulate } from './host.mjs'
import { rogue, seenTips } from './route.mjs'

const hooks = loadServerModules()
const { RIDES } = await import('../../src/lib/jetMounts.ts')
const { mountFrame, paintMount, SADDLE_Y, NOSE, dragonWidth, MH, POSES } = await import(
  '../../src/components/star-beast/mountArt.ts'
)
const { plumeBrush } = await import('../../src/components/star-beast/plumeBrush.ts')
const { JETS, jetRects } = await import('../../src/components/star-beast/jets.ts')
const { ENGINES } = await import('../../src/components/star-beast/jetEngines.ts')
const { pixelPath } = await import('../../src/components/star-beast/canvas.ts')
const { flightPlume } = await import('../src/flightPlume.ts')
const { station, stationSprites } = await import('../src/station.ts')
hooks.deregister()

const factory = () => createCanvas(1, 1)
// Pixel uploads stall some mini-game hosts. Record every attempt, including
// one that a fallback swallows, so the test can reject it.
function noUploads(ctx, attempts) {
  for (const method of ['createImageData', 'getImageData', 'putImageData'])
    ctx[method] = () => {
      attempts.push(method)
      throw new Error(method + ' on a game canvas')
    }
}

test('龙骑姿势画进同一张图集，首次生成和命中缓存均与单帧画布一致，不上传像素', () => {
  const sheets = [],
    attempts = []
  const sheet = () => {
    const c = factory()
    noUploads(c.getContext('2d'), attempts)
    sheets.push(c)
    return c
  }
  for (const ride of RIDES) {
    const width = dragonWidth(ride)
    const canvas = createCanvas(width, MH)
    const ctx = canvas.getContext('2d')
    ctx.translate(width - NOSE, SADDLE_Y)
    for (const t of [0, 17, 35, 17]) {
      ctx.clearRect(NOSE - width, -SADDLE_Y, width, MH)
      const args = [ride, t, t === 17, t === 35]
      paintMount(ctx, ...args, sheet)
      assert.ok(canvas.data().equals(mountFrame(...args, factory).data()), ride.id + ' ' + t)
    }
  }
  // Still, walking and breathing: one 6 x 3 sheet each, no per-pose canvases.
  assert.deepEqual(attempts, [])
  assert.equal(sheets.length, RIDES.length * 3)
  for (const c of sheets) assert.equal(c.height, (MH * POSES) / 6)
  // Odd ticks reuse the even pose: 18 poses per cycle.
  const ride = RIDES[0]
  assert.equal(mountFrame(ride, 16, false, false, factory), mountFrame(ride, 17, false, false, factory))
})

test('64 款尾焰每两帧重绘一张离屏小图，与矢量绘制逐像素一致，不上传像素', () => {
  const a = createCanvas(128, 180),
    b = createCanvas(128, 180)
  const sprite = a.getContext('2d'),
    vector = b.getContext('2d')
  let canvases = 0,
    fills = 0
  const attempts = []
  const counted = () => {
    canvases++
    const c = factory()
    const pen = c.getContext('2d')
    noUploads(pen, attempts)
    for (const method of ['fillRect', 'fill']) {
      const original = pen[method].bind(pen)
      pen[method] = (...args) => {
        fills++
        return original(...args)
      }
    }
    return c
  }
  for (const id of Object.keys(JETS)) {
    const brush = plumeBrush(id, counted)
    for (const [i, fuel] of [0.1, 1, 1.18].entries()) {
      const args = [i * 20, fuel, 0.13, 2.14]
      sprite.clearRect(0, 0, 128, 180)
      vector.clearRect(0, 0, 128, 180)
      const before = fills
      brush(sprite, ...args)
      // Painted offscreen, not on the target through the vector fallback.
      assert.ok(fills > before, id)
      jetRects(id, ...args).forEach((rects, ink) => {
        vector.fillStyle = JETS[id].inks[ink]
        pixelPath(rects)(vector)
      })
      assert.ok(a.data().equals(b.data()), id + ' ' + fuel)
      // The odd tick of the pair reuses the sprite even if thrust and wind moved.
      const n = fills
      brush(sprite, i * 20 + 1, fuel * 0.9, 0.05, 2.14)
      assert.equal(fills, n, id)
    }
  }
  assert.deepEqual(attempts, [])
  assert.equal(canvases, Object.keys(JETS).length)
})

test('离屏画布不可用时尾焰退回矢量绘制，画面不变', () => {
  const a = createCanvas(128, 180),
    b = createCanvas(128, 180)
  const broken = () => ({ width: 0, height: 0, getContext: () => null })
  for (const id of ['crane', 'polar', 'samurai']) {
    const brush = plumeBrush(id, broken)
    for (const frame of [0, 1, 2, 9]) {
      a.getContext('2d').clearRect(0, 0, 128, 180)
      b.getContext('2d').clearRect(0, 0, 128, 180)
      brush(a.getContext('2d'), frame, 0.8, 0.07, 2.14)
      jetRects(id, frame, 0.8, 0.07, 2.14).forEach((rects, ink) => {
        b.getContext('2d').fillStyle = JETS[id].inks[ink]
        pixelPath(rects)(b.getContext('2d'))
      })
      assert.ok(a.data().equals(b.data()), id + ' ' + frame)
    }
  }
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
    const g = simulate(target, { stored: { kit: { stock: { boost: 1 }, packed: ['boost'] }, tips: seenTips } })
    if (target === 'wechat') g.tap('本机试玩')
    g.tap('起飞')
    const events = new Map()
    for (let i = 0; i < rogue.touches.length; i += 2) events.set(rogue.touches[i], rogue.touches[i + 1] === 1)
    const [pick] = rogue.picks[0]
    for (let tick = 0; tick < pick; tick++) {
      if (events.has(tick)) g.touch(events.get(tick))
      // Multiple complete presses can occur between two display callbacks.
      if (tick % 6 === 5 || tick === pick - 1) g.step(1000 / 60)
      else g.elapse(1000 / 60)
    }
    // The same flight reaches the same card offer at the same distance.
    assert.ok(g.labels.has('选择一张卡牌'))
    assert.ok(g.labels.has(rogue.picks[0][1]))
    assert.ok(g.labels.has(rogue.pickMeters + ' m'))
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
  const g = simulate('wechat', { width: 780, height: 360, ratio: 3, stored: { tips: seenTips } })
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

test('飞行中不上传像素，屏幕与离屏绘图调用合计受控', () => {
  const key = 'crane/crane/crane'
  let calls = 0
  const attempts = []
  const g = simulate('wechat', {
    width: 844,
    height: 390,
    ratio: 3,
    stored: { album: { keys: [key], worn: key } },
    onCanvas(c) {
      const ctx = c.getContext('2d')
      noUploads(ctx, attempts)
      for (const method of ['fillRect', 'rect', 'fill', 'drawImage', 'clearRect', 'fillText', 'strokeText']) {
        const original = ctx[method].bind(ctx)
        ctx[method] = (...args) => {
          calls++
          return original(...args)
        }
      }
    },
  })
  g.tap('本机试玩')
  g.tap('起飞')
  g.touch(true)
  g.step()
  calls = 0
  const frames = 60
  for (let i = 0; i < frames; i++) g.step()
  assert.deepEqual(attempts, [])
  // The full-frame offscreen pass of 1.8.0 needed several thousand per frame.
  assert.ok(calls / frames < 1600, 'calls per frame ' + calls / frames)
})
