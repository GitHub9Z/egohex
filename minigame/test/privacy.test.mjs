import assert from 'node:assert/strict'
import test from 'node:test'
import { simulate } from './host.mjs'
import { readFileSync } from 'node:fs'

const turn = async (game) => {
  await new Promise((resolve) => setImmediate(resolve))
  game.step(0)
}
function boot({ width = 568, privacyError, priorConsent = false } = {}) {
  const events = []
  let requestConsent,
    grant,
    accepted = priorConsent
  const game = simulate('wechat', {
    width,
    wx: {
      onNeedPrivacyAuthorization(callback) {
        assert.equal(requestConsent, undefined)
        requestConsent = callback
      },
      getPrivacySetting({ success }) {
        success({ needAuthorization: !accepted })
      },
      requirePrivacyAuthorize({ success, fail }) {
        if (privacyError) return fail(privacyError)
        if (accepted) return success()
        requestConsent(({ event }) => {
          events.push(event)
          if (event === 'agree') {
            accepted = true
            success()
          }
          if (event === 'disagree') fail({ errno: 104 })
        })
      },
      openPrivacyContract() {
        events.push('contract')
      },
      getSetting({ success }) {
        success({ authSetting: {} })
      },
      createUserInfoButton(opts) {
        events.push(opts.text)
        return {
          onTap(fn) {
            grant = fn
          },
          destroy() {
            grant = undefined
          },
        }
      },
      login({ success }) {
        events.push('wx.login')
        success({ code: 'login-test' })
      },
      getUserInfo({ success }) {
        events.push('wx.getUserInfo')
        success({ rawData: '{}', signature: 'c'.repeat(40) })
      },
      request({ data, success }) {
        events.push(data.op)
        success({
          statusCode: 200,
          data: {
            pilot: '0123456789',
            version: 1,
            now: 100,
            profile: { best: [123, 0, 0, 0], units: 100, flights: 1, rides: [], outfits: [0], equipped: 0 },
            ...(data.op === 'login'
              ? { token: 'mock' }
              : { identity: { name: '云朵', avatarUrl: 'https://thirdwx.qlogo.cn/test/132' } }),
          },
        })
      },
    },
  })
  game.tap('微信登录')
  return {
    game,
    events,
    requestConsent,
    get grant() {
      return grant
    },
  }
}
test('微信首次登录先展示隐私指引，打开全文和切后台不代表同意，确认后再单独授权头像', async () => {
  const s = boot()
  const g = s.game
  await turn(g)
  assert.deepEqual(s.events, [])
  g.tap('没有，直接登录')
  assert.ok(g.labels.has('小喷友隐私保护'))
  assert.equal(s.grant, undefined)
  g.tapAt(15, 10)
  const [x, y] = g.labels.get('同意')
  g.touch(true, x, y)
  g.step()
  g.touch(false, 15, 10)
  g.touch(true, x, y)
  g.events.onTouchCancel({ changedTouches: [{ identifier: 1 }] })
  g.touch(false, x, y)
  g.step(250)
  assert.deepEqual(s.events, ['exposureAuthorization'])
  g.tap('《小喷友隐私保护指引》')
  g.events.onHide()
  g.events.onShow()
  assert.deepEqual(s.events, ['exposureAuthorization', 'contract'])
  g.tap('同意')
  await turn(g)
  assert.deepEqual(s.events, ['exposureAuthorization', 'contract', 'agree', '授权头像并登录'])
  s.grant({ errMsg: 'getUserInfo:ok' })
  await turn(g)
  assert.deepEqual(s.events.slice(4), ['wx.login', 'login', 'wx.getUserInfo', 'identity'])
  assert.ok(g.labels.has('云朵') && g.labels.has('起飞'))
})
test('拒绝隐私指引后不发起登录、头像、网络请求，仍可本机试玩', async () => {
  const s = boot()
  await turn(s.game)
  s.game.tap('没有，直接登录')
  s.game.tap('不同意')
  await turn(s.game)
  s.game.tap('本机试玩')
  assert.ok(s.game.labels.has('起飞'))
  assert.deepEqual(s.events, ['exposureAuthorization', 'disagree'])
})
test('直接登录等待授权时，弹窗可点击，多个隐私请求各上报一次曝光和一次决定', async () => {
  const s = boot({ width: 780 })
  await turn(s.game)
  s.game.tap('没有，直接登录')
  const other = []
  s.requestConsent(({ event }) => other.push(event))
  s.game.step()
  s.game.step()
  assert.deepEqual(s.events, ['exposureAuthorization'])
  assert.deepEqual(other, ['exposureAuthorization'])
  s.game.tap('同意')
  await turn(s.game)
  s.grant({ errMsg: 'getUserInfo:fail auth deny' })
  await turn(s.game)
  assert.deepEqual(s.events, ['exposureAuthorization', 'agree', '授权头像并登录', 'wx.login', 'login'])
  assert.deepEqual(other, ['exposureAuthorization', 'agree'])
  assert.ok(s.game.labels.has('起飞'))
})
test('已同意不重复展示，未声明用途的 1026 保留具体原因', async () => {
  const old = boot({ priorConsent: true })
  await turn(old.game)
  assert.deepEqual(old.events, ['没有，直接登录'])
  const current = boot({
    privacyError: {
      errno: 1026,
      errMsg: 'requirePrivacyAuthorize:fail please go to mp to announce your privacy usage',
    },
  })
  await turn(current.game)
  current.game.tap('没有，直接登录')
  await turn(current.game)
  assert.ok(current.game.labels.has('微信后台未声明个人信息用途（1026）'))
  assert.deepEqual(current.events, [])
  assert.doesNotMatch(
    readFileSync(new URL('../dist/douyin/game.js', import.meta.url), 'utf8'),
    /onNeedPrivacyAuthorization|exposureAuthorization/,
  )
})
