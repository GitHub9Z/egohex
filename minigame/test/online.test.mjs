import test from 'node:test'
import assert from 'node:assert/strict'
import { simulate } from './host.mjs'

const profile = {
  best: [95, 0, 0, 0],
  units: 2300,
  flights: 2,
  vault: { stock: {}, shelf: [], at: 0, accrued: 0 },
  rides: [],
  outfits: [0],
  equipped: 0,
  sound: true,
}
const base = { now: 2000, pilot: '0F11AB8CDE', profile, version: 3 }
const turn = async (game) => {
  await new Promise((resolve) => setImmediate(resolve))
  game.step(0)
}

test('拒绝授权不触发登录，隐私说明可读，本机试玩保留离线存档', async () => {
  const calls = []
  const game = simulate('wechat', {
    stored: { best: [321] },
    wx: {
      requirePrivacyAuthorize({ fail }) {
        calls.push('privacy')
        fail()
      },
      openPrivacyContract({ fail }) {
        calls.push('contract')
        fail()
      },
      login() {
        calls.push('login')
      },
      request() {
        calls.push('request')
      },
    },
  })
  assert.deepEqual(calls, [])
  game.tap('隐私指引')
  assert.ok(game.labels.has('小喷友 · 隐私指引'))
  game.tap('完整指引')
  game.tap('返回')
  game.tap('微信登录')
  game.tap('没有，直接登录')
  await turn(game)
  assert.ok(game.labels.has('未同意授权，可本机试玩'))
  game.tap('本机试玩')
  assert.ok(game.labels.has('321 m'))
  assert.ok(!game.labels.has('航线榜'))
  assert.deepEqual(calls, ['contract', 'privacy'])
})

test('服务尚未配置时提示原因，失败不循环重试', async () => {
  let count = 0
  const game = simulate('wechat', {
    width: 568,
    wx: {
      login({ success }) {
        success({ code: 'demo-id' })
      },
      request({ success }) {
        count++
        success({ statusCode: 503, data: { error: '微信登录尚未配置' } })
      },
    },
  })
  game.tap('微信登录')
  game.tap('没有，直接登录')
  await turn(game)
  for (let i = 0; i < 10; i++) game.step(100)
  assert.equal(count, 1)
  assert.ok(game.labels.has('微信登录尚未配置'))
  assert.ok(!game.labels.has('起飞'))
})

test('后台收到起飞凭证时自动暂停，结算失败不会提前入账，重试使用同一局', async () => {
  let ticket,
    attempts = 0,
    first
  const storage = new Map()
  const game = simulate('wechat', {
    storage,
    wx: {
      login({ success }) {
        success({ code: 'example' })
      },
      request({ data, success, fail }) {
        const ok = (fields) => success({ statusCode: 200, data: { ...base, ...fields } })
        if (data.op === 'login') return ok({ token: 'token-in-memory' })
        if (data.op === 'start') {
          ticket = () =>
            ok({
              ticket: {
                seed: 4,
                id: 'server-ticket',
                precision: true,
                loadout: { kit: [], buildings: [], perks: {} },
              },
              version: 4,
            })
          return
        }
        if (data.op === 'segment') {
          attempts++
          if (attempts === 1) {
            first = structuredClone(data)
            fail()
            return
          }
          assert.deepEqual(structuredClone(data), first)
          ok({
            profile: { ...profile, units: 3500 },
            version: 5,
            receipt: { units: 1200, bonus: 0, extracted: false, record: false },
          })
        }
      },
    },
  })
  game.tap('微信登录')
  game.tap('没有，直接登录')
  await turn(game)
  game.tap('起飞')
  game.events.onHide()
  ticket()
  await new Promise((resolve) => setImmediate(resolve))
  game.events.onShow()
  assert.ok(game.labels.has('暂停'))
  game.tap('继续飞')
  for (let i = 0; i < 500 && !attempts; i++) game.step(100)
  assert.equal(attempts, 1)
  await turn(game)
  for (let i = 0; i < 15; i++) game.step(100)
  assert.ok(game.labels.has('重试'))
  assert.ok(!game.labels.has('已到账'))
  assert.equal(storage.size, 1)
  assert.equal(first.segment.mode, 'crash')
  game.tap('重试')
  await turn(game)
  assert.equal(storage.size, 0)
  assert.equal(attempts, 2)
  assert.ok(game.labels.has('飞行结束'))
  assert.ok(game.labels.has('+0.1200'))
})

test('登录过期后清除云端画面，未登录数据不能进入榜单', async () => {
  const game = simulate('wechat', {
    stored: { best: [67] },
    wx: {
      login({ success }) {
        success({ code: 'example' })
      },
      request({ data, success }) {
        if (data.op === 'login') success({ statusCode: 200, data: { ...base, token: 'demo' } })
        else success({ statusCode: 401, data: { error: '请重新登录' } })
      },
    },
  })
  game.tap('微信登录')
  game.tap('没有，直接登录')
  await turn(game)
  assert.ok(game.labels.has('95 m'))
  game.tap('航线榜')
  await turn(game)
  assert.ok(game.labels.has('请重新登录'))
  game.tap('本机试玩')
  assert.ok(game.labels.has('67 m'))
})
