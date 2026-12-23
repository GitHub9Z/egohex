import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bundleClient } from '../client.mjs'
import { simulate } from './host.mjs'

const turn = async (game) => {
  await new Promise((resolve) => setImmediate(resolve))
  game.step(0)
}
const profile = {
  best: [226, 0, 0, 0],
  units: 12500,
  flights: 4,
  vault: { stock: {}, shelf: [], at: 0, accrued: 0 },
  rides: [],
  outfits: [0],
  equipped: 0,
  sound: true,
}
for (const target of ['wechat', 'douyin']) {
  test(target + ' · 明示授权、拒绝、签名转交、头像回退、移除及跨端隔离', async () => {
    const wx = target === 'wechat'
    const provider = wx ? '微信' : '抖音'
    const { outputFiles } = await bundleClient(target, true)
    const script = outputFiles[0].text
    assert.equal(script.includes('https://www.egohex.com/api/minigame/' + target), true)
    if (!wx) assert.doesNotMatch(script, /微信|好友榜|jetShowcase1|createUserInfoButton|\/minigame\/wechat/)
    else assert.doesNotMatch(script, /抖音|\/minigame\/douyin/)
    const avatarUrl = wx ? 'https://thirdwx.qlogo.cn/mmopen/avatar/132' : 'https://p3.douyinpic.com/avatar'
    let native,
      dy,
      identity,
      images = 0,
      closed = 0
    const sent = []
    const reply = { rawData: JSON.stringify({ nickName: '小飞鱼', avatarUrl }), signature: 'a'.repeat(40) }
    const g = simulate(target, {
      script,
      [wx ? 'wx' : 'tt']: {
        login({ success, force }) {
          if (!wx) assert.equal(force, true)
          success({ code: 'abc0101' })
        },
        createUserInfoButton(opts) {
          assert.ok(wx && opts.withCredentials)
          assert.deepEqual([opts.style.left, opts.style.top, opts.style.width], [262, 205, 256])
          return {
            onTap(fn) {
              native = fn
            },
            destroy() {
              closed++
              native = undefined
            },
          }
        },
        getUserInfo(opts) {
          assert.ok(!wx && opts.withCredentials)
          dy = opts
        },
        createImage() {
          images++
          return {
            set src(value) {
              assert.equal(value, avatarUrl)
              this.onerror()
            },
          }
        },
        request({ url, data, success }) {
          assert.equal(url, 'https://www.egohex.com/api/minigame/' + target)
          sent.push(structuredClone(data))
          if (data.op === 'identity') identity = data.proof ? { name: '小飞鱼', avatarUrl } : undefined
          success({
            statusCode: 200,
            data: {
              profile: structuredClone(profile),
              pilot: '1212121212',
              token: 'fake',
              version: 3,
              now: 3200,
              identity,
              leaders: [{ pilot: '3434343434', meters: 953, name: '纸飞机', avatarUrl }],
            },
          })
        },
      },
    })
    g.tap(provider + '登录')
    await turn(g)
    assert.ok(!native && !dy)
    assert.ok(g.labels.has('起飞'))
    g.tap('同步头像')
    if (wx) {
      const old = native
      g.tap('返回')
      old(reply)
      assert.equal(closed, 1)
      g.tap('同步头像')
      native({ errMsg: 'getUserInfo:fail auth deny' })
    } else {
      assert.equal(dy, undefined)
      g.tap('同步抖音头像昵称')
      const previous = dy
      g.tap('返回')
      g.tap('同步头像')
      previous.success(reply)
      g.tap('同步抖音头像昵称')
      dy.fail()
    }
    await turn(g)
    assert.equal(sent.length, 1)
    assert.ok(g.labels.has('未授权，继续使用当前资料'))
    const result = {
      ...reply,
      encryptedData: 'never-sent',
      iv: 'never-sent',
      openId: 'never-sent',
      userInfo: { nickName: '冒名' },
    }
    if (wx) native(result)
    else {
      g.tap('同步抖音头像昵称')
      dy.success(result)
    }
    await turn(g)
    assert.deepEqual(sent.at(-1), { op: 'identity', proof: reply })
    assert.equal(native, undefined)
    assert.ok(g.labels.has('小飞鱼'))
    for (let i = 0; i < 10; i++) g.step(60)
    assert.equal(images, 1)
    g.tap('航线榜')
    await turn(g)
    assert.ok(g.labels.has('纸飞机'))
    assert.equal(g.labels.has('好友榜'), wx)
    g.tap('我  ·  小飞鱼')
    g.tap('删除资料')
    await turn(g)
    assert.deepEqual(sent.at(-1), { op: 'identity', proof: null })
    assert.ok(g.labels.has('同步头像') && !g.labels.has('小飞鱼'))
    assert.equal(g.writes, 0)
  })
}

test('抖音匿名设备凭证不能登录、不能关联账号', async () => {
  const { outputFiles } = await bundleClient('douyin', true)
  let called = 0
  const g = simulate('douyin', {
    script: outputFiles[0].text,
    width: 568,
    tt: {
      login({ success }) {
        success({ anonymousCode: 'device-only' })
      },
      request() {
        called++
      },
    },
  })
  g.tap('抖音登录')
  await turn(g)
  assert.equal(called, 0)
  assert.ok(g.labels.has('无法获取抖音登录凭证'))
  g.tap('本机试玩')
  assert.ok(g.labels.has('起飞'))
})
