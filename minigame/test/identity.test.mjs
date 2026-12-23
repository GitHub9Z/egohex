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
    else {
      // The privacy notice names both audiences. The bundle must still exclude the other SDK and API.
      const disclosure = '另行授权后，微信和抖音玩家及运营可见头像昵称。'
      assert.ok(script.includes(disclosure))
      assert.doesNotMatch(
        script.replace(disclosure, ''),
        /抖音|\/minigame\/douyin|\btt\.(?:login|request|getUserInfo)/,
      )
    }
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
          assert.ok(wx)
          assert.equal(opts.withCredentials, opts.text !== '没有，直接登录')
          assert.deepEqual(
            [opts.style.left, opts.style.top, opts.style.width],
            opts.withCredentials ? [262, 205, 256] : [262, 148, 256],
          )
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
    assert.equal(native, undefined)
    g.tap(provider + '登录')
    if (wx) native({ errMsg: 'getUserInfo:fail auth deny' })
    else g.tap('没有，直接登录')
    await turn(g)
    assert.ok(!native && !dy)
    assert.ok(g.labels.has('起飞'))
    g.tap('同步头像')
    if (wx) {
      const old = native
      g.tap('返回')
      old(reply)
      assert.equal(closed, 2)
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
  g.tap('没有，直接登录')
  await turn(g)
  assert.equal(called, 0)
  assert.ok(g.labels.has('无法获取抖音登录凭证'))
  g.tap('本机试玩')
  assert.ok(g.labels.has('起飞'))
})

const wxAvatar = 'https://thirdwx.qlogo.cn/mmopen/avatar/132'
const verified = {
  rawData: JSON.stringify({ nickName: '云朵', avatarUrl: wxAvatar }),
  signature: 'b'.repeat(40),
}
function wxLogin({
  authorized = false,
  privacy = false,
  removed = false,
  getInfo,
  rejectUpload = false,
} = {}) {
  const calls = [],
    proofs = [],
    buttons = []
  let native
  const game = simulate('wechat', {
    wx: {
      getPrivacySetting({ success }) {
        success({ needAuthorization: privacy })
      },
      requirePrivacyAuthorize({ success }) {
        if (privacy) calls.push('privacy')
        privacy = false
        success()
      },
      getSetting({ success }) {
        success({ authSetting: { 'scope.userInfo': authorized } })
      },
      createUserInfoButton(opts) {
        buttons.push(opts)
        return {
          onTap(fn) {
            native = fn
          },
          destroy() {
            native = undefined
          },
        }
      },
      login({ success }) {
        calls.push('wx.login')
        success({ code: 'login-test' })
      },
      getUserInfo(opts) {
        calls.push('wx.getUserInfo')
        assert.equal(opts.withCredentials, true)
        assert.equal(opts.lang, 'zh_CN')
        if (getInfo) getInfo(opts)
        else
          opts.success({
            ...verified,
            userInfo: { nickName: '不采用' },
            iv: 'not-sent',
            encryptedData: 'not-sent',
          })
      },
      request({ data, header, success }) {
        calls.push(data.op)
        if (data.op === 'identity') {
          proofs.push(structuredClone(data))
          assert.equal(header.Authorization, 'Bearer current-session')
          if (rejectUpload) return success({ statusCode: 403, data: { error: '授权校验失败，请重新登录' } })
        }
        success({
          statusCode: 200,
          data: {
            profile: structuredClone(profile),
            pilot: '0123456789',
            version: 0,
            now: 100,
            ...(data.op === 'login'
              ? { token: 'current-session', identityRemoved: removed }
              : { identity: { name: '云朵', avatarUrl: wxAvatar } }),
          },
        })
      },
    },
  })
  game.tap('微信登录')
  return {
    game,
    calls,
    proofs,
    buttons,
    get native() {
      return native
    },
    allow() {
      authorized = true
    },
  }
}
test('微信登录先授权，获取本次登录态后再读签名，不信任按钮的旧签名', async () => {
  const s = wxLogin()
  await turn(s.game)
  assert.deepEqual(s.calls, [])
  assert.equal(s.buttons.length, 1)
  assert.equal(s.buttons[0].text, '没有，直接登录')
  assert.equal(s.buttons[0].withCredentials, false)
  const tap = s.native
  tap({
    errMsg: 'getUserInfo:ok',
    userInfo: { nickName: '不可直接提交' },
    rawData: 'old',
    signature: 'a'.repeat(40),
  })
  tap({ errMsg: 'getUserInfo:ok' })
  await turn(s.game)
  assert.deepEqual(s.calls, ['wx.login', 'login', 'wx.getUserInfo', 'identity'])
  assert.deepEqual(s.proofs, [{ op: 'identity', proof: verified, atLogin: true }])
  assert.equal(s.native, undefined)
  assert.ok(s.game.labels.has('云朵') && s.game.labels.has('起飞'))
  assert.equal(s.game.writes, 0)
})
test('已授权微信用户仅在点击登录后更新，首次隐私确认后再创建原生授权按钮', async () => {
  const known = wxLogin({ authorized: true })
  await turn(known.game)
  assert.deepEqual(known.calls, [])
  assert.equal(known.native, undefined)
  known.game.tap('没有，直接登录')
  await turn(known.game)
  assert.deepEqual(known.calls, ['wx.login', 'login', 'wx.getUserInfo', 'identity'])
  const first = wxLogin({ privacy: true })
  await turn(first.game)
  assert.equal(first.native, undefined)
  first.game.tap('没有，直接登录')
  await turn(first.game)
  assert.deepEqual(first.calls, ['privacy'])
  assert.equal(first.buttons[0].text, '授权头像并登录')
  first.native({ errMsg: 'getUserInfo:ok' })
  await turn(first.game)
  assert.deepEqual(first.calls, ['privacy', 'wx.login', 'login', 'wx.getUserInfo', 'identity'])
})
test('同意后只返回 userInfo 或空回调，已确认权限时只补读一次签名', async () => {
  for (const r of [{ userInfo: { nickName: '云朵' } }, undefined]) {
    const s = wxLogin()
    await turn(s.game)
    s.native({ errMsg: 'getUserInfo:fail auth deny' })
    await turn(s.game)
    s.game.tap('同步头像')
    await turn(s.game)
    s.allow()
    s.native(r)
    await turn(s.game)
    assert.deepEqual(s.calls, ['wx.login', 'login', 'wx.getUserInfo', 'identity'])
    assert.deepEqual(s.proofs, [{ op: 'identity', proof: verified }])
    assert.ok(s.game.labels.has('云朵'))
  }
})
test('拒绝、配置错误、删除资料和取消登录均不读取或提交头像', async () => {
  for (const [reply, message] of [
    [{ errMsg: 'getUserInfo:fail auth deny' }, '未授权，继续使用当前资料'],
    [
      { errMsg: 'getUserInfo:fail api scope is not declared in the privacy agreement', errno: 112 },
      '游戏未声明头像昵称权限（112）',
    ],
    [
      { errMsg: 'getUserInfo:fail please implement the privacy pop-up feature', errno: 1026 },
      '隐私弹窗未启用（1026）',
    ],
    [
      { errMsg: 'getUserInfo:fail please go to mp to announce your privacy usage', errno: 1026 },
      '微信后台未声明个人信息用途（1026）',
    ],
  ]) {
    const s = wxLogin()
    await turn(s.game)
    s.native(reply)
    await turn(s.game)
    assert.deepEqual(s.calls, ['wx.login', 'login'])
    assert.ok(s.game.labels.has('起飞') && s.game.labels.has(message))
  }
  const removed = wxLogin({ authorized: true, removed: true })
  await turn(removed.game)
  removed.game.tap('没有，直接登录')
  await turn(removed.game)
  assert.deepEqual(removed.calls, ['wx.login', 'login'])
  const cancel = wxLogin({ authorized: true })
  await turn(cancel.game)
  cancel.game.tapAt(260, 110)
  assert.deepEqual(cancel.calls, [])
})
test('微信资料缺签名、服务器拒绝同步均保留正常云登录，离开登录页后回调无效', async () => {
  for (const rejectUpload of [true, false]) {
    const s = wxLogin({
      rejectUpload,
      getInfo: ({ success }) => success(rejectUpload ? verified : { rawData: 'unsigned' }),
    })
    await turn(s.game)
    s.native({ errMsg: 'getUserInfo:ok' })
    await turn(s.game)
    assert.equal(s.proofs.length, rejectUpload ? 1 : 0)
    assert.ok(s.game.labels.has('起飞') && s.game.labels.has('同步头像'))
    assert.ok(s.game.labels.has(rejectUpload ? '头像未同步，可在大厅重试' : '微信未返回签名，请重新登录'))
    assert.equal(s.calls.filter((c) => c === 'wx.getUserInfo').length, 1)
  }
  const s = wxLogin()
  await turn(s.game)
  const old = s.native
  s.game.tapAt(260, 110)
  s.game.tap('本机试玩')
  old({ errMsg: 'getUserInfo:ok' })
  await turn(s.game)
  assert.equal(s.native, undefined)
  assert.deepEqual(s.calls, [])
})

test('无邀请卡时先选择，切换到键盘后原生直登按钮失效，返回可直接登录', async () => {
  const s = wxLogin()
  await turn(s.game)
  assert.ok(s.game.labels.has('有邀请码吗？'))
  assert.equal(s.buttons[0].text, '没有，直接登录')
  assert.ok(!s.game.labels.has('选填'))
  const stale = s.native
  s.game.tap('有，去填写')
  await turn(s.game)
  assert.ok(s.game.labels.has('选填'))
  assert.equal(s.buttons.at(-1).text, '直接登录')
  const empty = s.native
  s.game.tap('3')
  stale({ errMsg: 'getUserInfo:ok' })
  empty({ errMsg: 'getUserInfo:ok' })
  await turn(s.game)
  assert.deepEqual(s.calls, [])
  assert.equal(s.native, undefined)
  s.game.tapAt(235, 78)
  await turn(s.game)
  assert.ok(s.game.labels.has('有邀请码吗？'))
  assert.equal(s.buttons.at(-1).text, '没有，直接登录')
  s.native({ errMsg: 'getUserInfo:fail auth deny' })
  await turn(s.game)
  assert.ok(s.game.labels.has('起飞'))
  assert.deepEqual(s.calls, ['wx.login', 'login'])
})
