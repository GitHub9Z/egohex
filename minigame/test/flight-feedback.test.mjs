import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { readFileSync } from 'node:fs'
import { bundleClient } from '../client.mjs'
import { effects } from '../sounds.mjs'
import { simulate } from './host.mjs'
import { edges } from './route.mjs'

test('音效包的本地 WAV 可解码，尾部归零，金币五档各自独立', () => {
  const pitches = []
  for (const key of effects) {
    const wav = readFileSync(new URL('../assets/effects/' + key + '.wav', import.meta.url))
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
    assert.equal(wav.readUInt32LE(40), wav.length - 44)
    assert.equal(wav.readUInt16LE(34), 16)
    assert.equal(wav.readUInt16LE(22), 1)
    assert.equal(wav.readInt16LE(wav.length - 2), 0)
    let peak = 0
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)))
    assert.ok(peak > 11000 && peak < 30200, key)
    if (key.startsWith('coin')) {
      // Equal-length notes can have distinct pitches. Count rising zero crossings
      // in the sustained part of each 16-bit mono recording.
      const hz = wav.readUInt32LE(24)
      const start = Math.round(0.01 * hz)
      const end = Math.round(0.13 * hz)
      let cycles = 0
      for (let sample = start; sample < end; sample++) {
        const offset = 44 + sample * 2
        if (wav.readInt16LE(offset - 2) <= 0 && wav.readInt16LE(offset) > 0) cycles++
      }
      pitches.push((cycles * hz) / (end - start))
    }
  }
  assert.equal(pitches.length, 5)
  for (const [i, hz] of [1046.5, 1174.7, 1318.5, 1568, 1760].entries())
    assert.ok(Math.abs(pitches[i] - hz) < 10, 'coin ' + (i + 1) + ' · ' + pitches[i] + ' Hz')
})

for (const target of ['wechat', 'douyin']) {
  test(target + ' · 套装与龙骑可切换，业主头像按需加载，密集金币和道具同帧发声', async () => {
    const wx = target === 'wechat'
    const script = (await bundleClient(target, true)).outputFiles[0].text
    const pilot = '1212121212'
    const owner = 'AE084FC031'
    const avatarUrl = 'https://thirdwx.qlogo.cn/mmopen/example/132'
    const player = {
      name: '飞龙',
      pilot: owner,
      meters: 2093,
      ride: 'frost',
      look: { head: 'dragon', body: 'rally', back: 'sunwing', scene: 'eclipse' },
      stations: [{ id: 2, level: 8 }],
    }
    const other = {
      name: '飞鱼',
      pilot,
      meters: 621,
      ride: 'race',
      look: { head: 'lion', body: 'lion', back: 'lion', scene: 'prism' },
    }
    const profile = {
      best: [621, 0, 0, 0],
      units: 1,
      flights: 4,
      vault: { stock: {}, shelf: [], at: 0, accrued: 0 },
      rides: [],
      outfits: [0],
      equipped: 0,
      sound: true,
    }
    const cues = [],
      loaded = []
    let time = 0
    const endpoint = {
      login({ success }) {
        success({ code: 'session' })
      },
      createImage() {
        const img = createCanvas(24, 24)
        Object.defineProperty(img, 'src', {
          set(url) {
            loaded.push(url)
            const c = img.getContext('2d')
            c.fillStyle = '#fe11e3'
            c.fillRect(0, 0, 24, 24)
            queueMicrotask(() => img.onload())
          },
        })
        return img
      },
      createInnerAudioContext() {
        return {
          play() {
            cues.push({ time, src: this.src, gain: this.volume })
          },
          stop() {},
        }
      },
      request({ success }) {
        success({
          statusCode: 200,
          data: {
            version: 0,
            pilot,
            now: 30,
            token: 'fake',
            profile: structuredClone(profile),
            leaders: [player, other],
            ticket: {
              seed: 2,
              precision: true,
              id: 'demo',
              loadout: {
                perks: {},
                kit: ['boost'],
                buildings: [
                  { id: 0, owner, name: '飞龙', level: 8, avatarUrl },
                  { id: 1, owner, name: '飞龙', level: 6, avatarUrl },
                  { id: 8, owner, name: '远方', level: 3, avatarUrl: avatarUrl + '?far' },
                ],
              },
            },
          },
        })
      },
    }
    const g = simulate(target, { width: wx ? 568 : 780, script, [wx ? 'wx' : 'tt']: endpoint })
    async function tap(name) {
      g.tap(name)
      await new Promise((resolve) => setImmediate(resolve))
      g.step(0)
    }
    await tap(wx ? '微信登录' : '抖音登录')
    await tap('没有，直接登录')
    await tap('航线榜')
    assert.ok(g.labels.has('霜蓝极光') && g.labels.has('赤焰龙') && g.labels.has('太阳神翼'))
    g.tapAt(138, 158)
    assert.ok(g.labels.has('赤焰奔雷') && g.labels.has('金睛醒狮'))
    assert.ok(!g.labels.has('暂无航站'))
    g.tapAt(35, 28)
    await tap('起飞')
    let held = false
    for (let i = 0; i < 115; i++) {
      if (edges.includes(i)) g.touch((held = !held))
      time = i + 1
      g.step(1000 / 60)
      if (i === 1) await new Promise((r) => setImmediate(r))
    }
    assert.deepEqual(loaded, [avatarUrl])
    assert.ok(g.labels.has('#' + owner))
    assert.ok(g.labels.has('飞龙'))
    const pixels = g.screen.getContext('2d').getImageData(g.screen.width - 160, 53, 145, 50).data
    assert.ok(
      pixels.some((r, i) => i % 4 === 0 && r === 254 && pixels[i + 1] === 17 && pixels[i + 2] === 227),
    )
    const coins = cues.filter((c) => c.src.startsWith('audio/coin'))
    assert.ok(coins.length > 10)
    assert.deepEqual(
      coins.slice(0, 5).map((c) => c.src),
      ['coin', 'coin2', 'coin3', 'coin4', 'coin5'].map((f) => 'audio/' + f + '.wav'),
    )
    assert.ok(coins.every((c) => c.gain > 0.24 && c.gain <= 0.66))
    assert.ok(coins.some((c, i) => i && c.time - coins[i - 1].time < 5))
    assert.ok(
      coins.some((c) => cues.some((other) => other.src === 'audio/find.wav' && other.time === c.time)),
    )
    assert.ok(coins.some((c, i) => i && c.time - coins[i - 1].time > 24 && c.src === 'audio/coin.wav'))
  })
}
