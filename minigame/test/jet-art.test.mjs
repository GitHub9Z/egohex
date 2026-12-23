import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'
import { simulate } from './host.mjs'

const hooks = loadServerModules()
const { CATALOG } = await import('../../src/lib/starBeast.ts')
const { JETS, jetRects } = await import('../../src/components/star-beast/jets.ts')
hooks.deregister()

// Compare occupied pixels only. Colour swaps, draw order and scanline packing
// cannot give two silhouettes different signatures.
function footprint(layers) {
  const mask = Buffer.alloc(192 * 160)
  let length = 0
  for (const rects of layers) {
    assert.equal(rects.length % 4, 0)
    for (let i = 0; i < rects.length; i += 4) {
      const [x, y, w, h] = rects.slice(i, i + 4)
      assert.ok([x, y, w, h].every(Number.isInteger))
      assert.ok(w > 0 && h > 0 && x >= -32 && x + w <= 160 && y >= 30 && y + h <= 190)
      length = Math.max(length, y + h - 35)
      for (let j = y; j < y + h; j++) {
        const start = (j - 30) * 192 + x + 32
        mask.fill(1, start, start + w)
      }
    }
  }
  return { mask, length }
}

test('全系喷口对齐，推力拉长火芯，去色后每款主题动效仍可区分', () => {
  const distinct = new Set()
  for (const [skin] of CATALOG.back) {
    const { ports, inks } = JETS[skin]
    const signatures = []
    for (const frame of [0, 7, 22, 39, 63]) {
      const full = jetRects(skin, frame, 1, 0.05, 2.14)
      assert.equal(full.length, inks.length)
      assert.ok(full.reduce((n, r) => n + r.length / 4, 0) < 800, skin)
      const core = footprint(full.slice(1, 5))
      const wake = footprint(full.slice(5))
      const coast = footprint(jetRects(skin, frame, 0.1, 0.05, 2.14))
      assert.ok(core.length >= 78 && core.length > 2 * coast.length, skin)
      assert.ok(wake.length >= 86 && wake.length <= 116, skin)
      for (const port of ports) assert.ok(core.mask[5 * 192 + port + 32], skin)
      signatures.push(wake.mask.toString('base64'))
    }
    assert.equal(new Set(signatures).size, signatures.length, skin)
    distinct.add(signatures.join(''))
  }
  assert.equal(distinct.size, CATALOG.back.length)
})

for (const target of ['wechat', 'douyin']) {
  test(target + ' · 窄屏试喷随时间变化，不改动未穿戴的收藏和存档', () => {
    const g = simulate(target, {
      width: 568,
      stored: { album: { keys: ['witch/witch/witch'], meters: 250 } },
    })
    if (target === 'wechat') g.tap('本机试玩')
    g.tap('卡包')
    g.tap('套装')
    const crop = () => g.screen.getContext('2d').getImageData(376, 114, 153, 65).data
    const before = crop()
    g.step(200)
    const after = crop()
    let changed = 0
    for (let i = 0; i < before.length; i += 4) if (Math.abs(before[i] - after[i]) > 50) changed++
    assert.ok(changed > 100)
    assert.equal(g.writes, 0)
    assert.ok(g.labels.has('穿戴'))
  })
}
