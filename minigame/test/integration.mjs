// Exercise the packaged game through the actual Next.js handler. Only wx.login, the
// network transport and Mongo connection are replaced; no real WeChat call is made.
import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'
import { withDatabase } from '../../tests/helpers/mongo.mjs'
import { simulate } from './host.mjs'
import { edges, flyRogue, rogue, seenTips, waitForButtons } from './route.mjs'

const moduleUrl = (src) => 'data:text/javascript,' + encodeURIComponent(src)
const connection = moduleUrl(`
  let db
  export const useDb = value => { db = value }
  export const getDb = async () => db
  export const mongoEnabled = () => true
`)
const identity = moduleUrl(`
  import { authorize, configured, verifiedIdentity, login as exchange } from '${new URL('../../server/minigame/login.ts', import.meta.url)}'
  export { authorize,configured,verifiedIdentity }
  export const login = (db,code,_,platform) => exchange(db, code, async () => ({openId:'test-openid-' + code,sessionKey:'test-signing-key-'+code}),platform)
`)
const hooks = loadServerModules(
  new Map([
    ['@server/db/mongo', connection],
    ['@server/minigame/login', identity],
    ['next/server', import.meta.resolve('next/server.js')],
  ]),
)
const { useDb } = await import(connection)
const { POST } = await import('../../app/api/minigame/wechat/route.ts')
const { POST: douyin } = await import('../../app/api/minigame/douyin/route.ts')
const { miniPlayers } = await import('../../server/admin/miniPlayers.ts')
const { gameLogs } = await import('../../server/admin/gameLogs.ts')
const { adminExpectedToken } = await import('../../server/admin/auth.ts')
const { baseline } = await import('../../src/lib/miniBalance.ts')
const settings = await import('../../app/api/admin/minigame-balance/route.ts')
hooks.deregister()

test('微信包 → Next API → 临时 MongoDB，断网补结算、重登、换装与航线榜', () =>
  withDatabase(async (db) => {
    useDb(db)
    const players = db.collection('minigame_players')
    const storage = new Map()
    const sent = []
    let active,
      drop = '',
      user = 'pilot01'
    const wx = {
      requirePrivacyAuthorize({ success }) {
        success()
      },
      login({ success }) {
        success({ code: user })
      },
      request(opts) {
        active = (async () => {
          const { url, method, header, data } = opts
          assert.equal(url, 'https://www.egohex.com/api/minigame/wechat')
          assert.equal(method, 'POST')
          if (data.op === 'login') assert.ok(!header.Authorization)
          else assert.match(header.Authorization, /^Bearer [0-9a-f]{64}$/)
          sent.push(structuredClone(data))
          const response = await POST(
            new Request(url, { method, headers: header, body: JSON.stringify(data) }),
          )
          const body = await response.json()
          assert.equal(response.status, 200, JSON.stringify(body.error))
          assert.equal(response.headers.get('cache-control'), 'private, no-store')
          if (data.op === 'start') {
            // Align both ends with the recorded route and enough elapsed time for a real flight.
            body.ticket.seed = 2
            await players.updateOne(
              { 'flight.id': body.ticket.id },
              // The 1.9 route runs about 35 seconds to its second exit. A lost start
              // reply is recovered only within a minute, so stay inside both limits.
              { $set: { 'flight.seed': 2, 'flight.began': Date.now() - 45000 } },
            )
          }
          if (data.op === drop) {
            drop = ''
            opts.fail()
          } else opts.success({ statusCode: response.status, data: body })
        })()
      },
    }
    async function draw(g) {
      for (;;) {
        await new Promise((resolve) => setImmediate(resolve))
        const last = active
        await last
        await new Promise((resolve) => setImmediate(resolve))
        if (active === last) break
      }
      g.step(0)
    }
    const boot = () =>
      simulate('wechat', { wx, storage, stored: { units: 990000, best: [12345], flights: 777, tips: seenTips } })
    const game = boot()
    assert.equal(sent.length, 0)
    game.tap('微信登录')
    game.tap('没有，直接登录')
    game.tap('没有，直接登录')
    await draw(game)
    assert.equal(sent.length, 1)
    assert.ok(game.labels.has('0 m'))
    await players.updateOne({}, { $set: { 'profile.kit': { stock: { boost: 1 }, packed: ['boost'] } } })
    drop = 'start'
    game.tap('起飞')
    game.tap('起飞')
    await draw(game)
    // The 1.9 rules: a card offer on the way, then two exits.
    let tick = 0
    for (const [end] of rogue.gates) {
      flyRogue(game, tick, end)
      tick = end
      waitForButtons(game)
      if (end === rogue.gates[0][0]) game.tap('继续飞')
    }
    drop = 'segment'
    game.tap('撤离')
    await draw(game)
    assert.ok(game.labels.has('重试'))
    assert.ok(!game.labels.has('撤离成功'))
    assert.equal(sent.filter((r) => r.op === 'start').length, 1)
    assert.deepEqual(sent[2], { op: 'profile', launch: sent[1].launch })
    assert.deepEqual(sent[3].segment.edges, rogue.edges)
    assert.deepEqual(sent[3].segment.actions, rogue.actions)
    assert.equal(sent[1].rules, 'rogue')
    assert.equal(storage.size, 1)
    assert.ok(!JSON.stringify([...storage]).includes('token'))
    assert.equal(game.stored.units, 990000)
    user = 'pilot02'
    const other = boot()
    other.tap('微信登录')
    other.tap('没有，直接登录')
    await draw(other)
    assert.ok(other.labels.has('0 m'))
    assert.equal(storage.size, 1)
    user = 'pilot01'
    const back = boot()
    back.tap('微信登录')
    back.tap('没有，直接登录')
    await draw(back)
    assert.equal(storage.size, 0)
    assert.ok(back.labels.has('上一局已结算'))
    assert.ok(back.labels.has('444 m'))
    // Distance and coins at the 40% payout ratio, plus the spark chest found on the way.
    assert.equal((await players.findOne({ 'profile.flights': 1 })).profile.units, 4147 + 4000)
    back.tap('航线榜')
    await draw(back)
    assert.ok(back.labels.has('TOP 5') && back.labels.has('我'))
    back.tapAt(37, 28)
    back.tap('展柜')
    // Two blue relics came home. The later one on the shelf grid is the anchor.
    back.tap('×1')
    drop = 'change'
    back.tap('系统回收 +0.108')
    back.tap('确认回收')
    await draw(back)
    assert.equal(sent.filter((r) => r.op === 'change').length, 1)
    assert.equal(sent.at(-1).op, 'profile')
    assert.ok(back.labels.has('0.9227'))
    back.tapAt(37, 28)
    back.tap('换装')
    assert.ok(back.labels.has('还没有套装'))
    assert.ok(!back.labels.has('醒狮贺岁'))
    const player = await players.findOne({ 'profile.flights': 1 })
    assert.equal(player.profile.units, 9227)
    assert.equal(player.profile.equipped, 0)
    assert.deepEqual(player.profile.vault.stock, { anchor: 0, crest2: 1 })
    assert.equal(back.stored.units, 990000)
    assert.equal(await players.countDocuments({}), 2)
    assert.equal(player.profile.album.meters, 444)
    back.tap('去开包')
    drop = 'change'
    back.tap('开一包')
    await draw(back)
    assert.equal(sent.at(-1).op, 'profile')
    assert.equal(sent.filter((r) => r.change?.kind === 'open').length, 1)
    back.tap('套装')
    back.tap('穿戴')
    await draw(back)
    const latest = await players.findOne({ 'profile.flights': 1 })
    assert.equal(latest.profile.album.keys.length, 1)
    assert.equal(latest.profile.album.worn, latest.profile.album.keys[0])
    assert.equal(latest.profile.units, 9227)
    assert.equal(back.stored.units, 990000)

    // Native grant has no signature. Only data obtained after wx.login can bind to this player.
    let press
    const avatarUrl = 'https://thirdwx.qlogo.cn/mmopen/test/132'
    const rawData = JSON.stringify({ nickName: '云朵', avatarUrl })
    wx.createUserInfoButton = () => ({
      onTap(cb) {
        press = cb
      },
      destroy() {
        press = undefined
      },
    })
    wx.getUserInfo = ({ success }) =>
      success({
        rawData,
        signature: createHash('sha1')
          .update(rawData + 'test-signing-key-' + user)
          .digest('hex'),
      })
    const authorized = boot()
    assert.equal(press, undefined)
    authorized.tap('微信登录')
    press({ errMsg: 'getUserInfo:ok', userInfo: { nickName: '忽略未签名资料' } })
    await draw(authorized)
    assert.ok(authorized.labels.has('云朵') && authorized.labels.has('444 m'))
    assert.deepEqual(
      sent.slice(-2).map((r) => r.op),
      ['login', 'identity'],
    )
    const synced = await players.findOne({ _id: player._id })
    assert.deepEqual(synced.identity, { name: '云朵', avatarUrl })
    assert.equal(synced.profile.units, latest.profile.units)
  }))

test('里程由回放结算，旧档迁移和并发开包不会重复发放', () =>
  withDatabase(async (db) => {
    const hooks = loadServerModules()
    const { openGame, play } = await import('../../server/minigame/store.ts')
    hooks.deregister()
    const col = db.collection('minigame_players')
    const id = 'old-pilot'
    await openGame(db, id)
    await col.updateOne(
      { _id: id },
      {
        $unset: { 'profile.album': 1 },
        $set: { 'profile.units': 400, 'profile.equipped': 1, 'profile.outfits': [0, 1] },
      },
    )
    const current = await openGame(db, id)
    assert.deepEqual(current.profile.album.keys, ['lion/lion/lion'])
    assert.equal(current.profile.album.worn, 'lion/lion/lion')
    assert.equal(current.profile.album.shopCount, 1)
    const open = (version, count) =>
      play(db, id, { op: 'change', version, change: { kind: 'open', count, meters: 2000 } })
    await assert.rejects(open(0, 10), { status: 400 })
    const parallel = await Promise.allSettled([open(0, 1), open(0, 1)])
    assert.equal(parallel.filter((s) => s.status === 'fulfilled').length, 1)
    assert.equal(parallel.find((s) => s.status === 'rejected').reason.status, 409)
    const stored = await play(db, id, { op: 'profile' })
    assert.equal(stored.profile.units, 400)
    assert.equal(stored.profile.equipped, 0)
    assert.equal(stored.profile.album.keys.length, 2)
    assert.equal(stored.profile.album.shopCount, 1)
    const extra = await play(db, id, {
      op: 'change',
      version: 1,
      change: { kind: 'open', count: 1, meters: 2000 },
    })
    assert.equal(extra.profile.album.keys.length, 3)
    await assert.rejects(open(2, 1), { status: 400 })
    await assert.rejects(play(db, id, { op: 'change', version: 2, change: { kind: 'wear', key: 'fake' } }), {
      status: 400,
    })
    const result = await play(db, id, {
      op: 'change',
      version: 2,
      change: { kind: 'wear', key: stored.profile.album.keys[0] },
    })
    assert.equal(result.profile.album.worn, stored.profile.album.keys[0])
  }))

test('回收与入账原子完成，跨账号固定价购同款，历史编号和奖池排除永久保留', () =>
  withDatabase(async (db) => {
    const hooks = loadServerModules()
    const { openGame, play } = await import('../../server/minigame/store.ts')
    hooks.deregister()
    const col = db.collection('minigame_players')
    for (const id of ['seller', 'buyer']) await openGame(db, id)
    const key = 'eclipse/eclipse/sunwing'
    await col.updateOne({ _id: 'seller' }, { $set: { 'profile.album.keys': [key] } })
    await col.updateOne({ _id: 'buyer' }, { $set: { 'profile.units': 350000 } })
    const change = (id, version, kind) =>
      play(db, id, { op: 'change', version, change: { kind, key, price: -100 } })
    await assert.rejects(change('buyer', 0, 'buy'), { status: 400 })
    const concurrent = await Promise.allSettled([change('seller', 0, 'sell'), change('seller', 0, 'sell')])
    assert.deepEqual(concurrent.map((c) => c.status).sort(), ['fulfilled', 'rejected'])
    await assert.rejects(change('seller', 1, 'sell'), { status: 400 })
    await assert.rejects(change('seller', 1, 'wear'), { status: 400 })
    const catalog = await play(db, 'buyer', { op: 'shop', page: 0 })
    assert.deepEqual(catalog.shop, { keys: [key], total: 1, page: 0 })
    assert.equal(JSON.stringify(catalog.shop).includes('seller'), false)
    const bought = await change('buyer', 0, 'buy')
    assert.equal(bought.profile.units, 50000)
    assert.equal(bought.profile.album.shopCount, 1)
    await assert.rejects(change('buyer', 1, 'buy'), { status: 400 })
    const opened = await play(db, 'buyer', { op: 'change', version: 1, change: { kind: 'open', count: 1 } })
    assert.equal(opened.profile.album.keys.length, 2)
    assert.notEqual(opened.profile.album.keys[1], key)
    assert.equal((await openGame(db, 'seller')).profile.units, 20000)
    await col.updateOne({ _id: 'seller' }, { $set: { 'profile.units': 300000 } })
    const own = await change('seller', 1, 'buy')
    assert.deepEqual(own.profile.album.keys, [key])
    assert.equal(own.profile.album.shopCount, 0)
    assert.equal(own.profile.units, 0)
    assert.deepEqual((await play(db, 'buyer', { op: 'shop', page: 0 })).shop.keys, [key])
  }))
test('锁定真实穿戴，忽略自报倍率，飞行中换装不改变回放，重复提交不加钱', () =>
  withDatabase(async (db) => {
    const hooks = loadServerModules()
    const { openGame, play } = await import('../../server/minigame/store.ts')
    const { flightUnits } = await import('../../src/lib/jetRun.ts')
    hooks.deregister()
    const id = 'pilot'
    await openGame(db, id, 0)
    const col = db.collection('minigame_players')
    const key = 'eclipse/eclipse/sunwing'
    await col.updateOne(
      { _id: id },
      {
        $set: {
          'profile.album.keys': [key],
          'profile.album.worn': key,
          'profile.kit': { stock: { boost: 1 }, packed: ['boost'] },
        },
      },
    )
    const { ticket } = await play(
      db,
      id,
      { op: 'start', version: 0, rules: 'gear', track: 0, starter: 'rush', perks: { miles: 999 } },
      100,
    )
    assert.deepEqual(ticket.loadout, { perks: { coin: 25, guard: 36, miles: 20 }, buildings: [] })
    await col.updateOne({ _id: id }, { $set: { 'flight.seed': 2 } })
    await play(db, id, { op: 'change', version: 1, change: { kind: 'outfit', index: 0 } }, 200)
    const segment = {
      op: 'segment',
      segment: {
        id: ticket.id,
        from: 0,
        ticks: 527,
        mode: 'extract',
        edges: edges.filter((t) => t < 527),
        actions: [],
        units: 99999,
      },
    }
    const done = await play(db, id, segment, 20000)
    const row = await col.findOne({ _id: id })
    assert.equal(
      done.receipt.units,
      Math.floor(flightUnits(113, row.flight.stats.coins, 0, ticket.loadout.perks) * 0.4),
    )
    assert.equal(done.profile.best[0], 113)
    assert.equal(row.scores.t0, 113)
    assert.equal(done.profile.album.meters, 135)
    assert.equal(done.profile.album.worn, null)
    const again = await play(db, id, segment, 21000)
    assert.equal(again.profile.units, done.profile.units)
    assert.equal(again.profile.flights, 1)
  }))

test('共享地块全服唯一、跨图隔离，结算访客、去重、升级与并发领取', () =>
  withDatabase(async (db) => {
    const hooks = loadServerModules()
    const { openGame, play } = await import('../../server/minigame/store.ts')
    const { ensureLandIndex } = await import('../../server/minigame/ports.ts')
    const { buildUnits, resale, pilotName } = await import('../../src/lib/miniPort.ts')
    hooks.deregister()
    const col = db.collection('minigame_players')
    await ensureLandIndex(db)
    for (const id of ['a', 'b', 'c', 'd']) await openGame(db, id)
    await col.updateMany({}, { $set: { 'profile.units': 12000000 } })
    let clock = 0
    const change = async (id, c, version) =>
      play(db, id, { op: 'change', version: version ?? (await openGame(db, id)).version, change: c }, clock)
    const buy = (id, level = 0, week = 0) =>
      change(id, {
        kind: 'build',
        id: 3,
        level,
        target: level + 1,
        quote: buildUnits(3, level, level + 1, week),
        price: 0,
      })
    const res = await Promise.allSettled([buy('a'), buy('b')])
    assert.equal(res.filter((r) => r.status === 'fulfilled').length, 1)
    const [owner, visitor] = res[0].status === 'fulfilled' ? ['a', 'b'] : ['b', 'a']
    assert.equal((await openGame(db, visitor)).profile.units, 12000000)
    const winner = await openGame(db, owner)
    assert.equal(winner.profile.units, 9010000)
    const route = async (track = 0) => (await play(db, visitor, { op: 'port', track }, clock)).port
    const lease = winner.profile.lots[0].lease
    assert.ok(lease)
    assert.deepEqual((await route()).buildings, [
      { id: 3, level: 1, owner: winner.pilot, name: pilotName(winner.pilot), lease },
    ])
    assert.equal((await route(1)).buildings.length, 0)
    await assert.rejects(change(visitor, { kind: 'collect', track: 0, units: 123 }), { status: 400 })
    async function fly(id, now, before, landlord = winner.pilot) {
      clock = now
      await col.updateOne(
        { _id: id },
        { $set: { 'profile.kit': { stock: { boost: 1 }, packed: ['boost'] } } },
      )
      const current = await openGame(db, id)
      const { ticket } = await play(
        db,
        id,
        { op: 'start', version: current.version, track: 0, rules: 'gear', starter: 'rush', buildings: [] },
        now,
      )
      assert.equal(ticket.loadout.buildings[0].owner, landlord)
      await col.updateOne({ _id: id }, { $set: { 'flight.seed': 2 } })
      await before?.()
      const end = {
        op: 'segment',
        segment: {
          id: ticket.id,
          from: 0,
          ticks: 527,
          mode: 'extract',
          edges: edges.filter((t) => t < 527),
          actions: [],
        },
      }
      const done = await play(db, id, end, now + 12000)
      await play(db, id, end, now + 13000)
      assert.equal(done.profile.best[0], 113)
      assert.equal(done.profile.units - current.profile.units, done.receipt.units)
    }
    await fly(owner, 1000)
    assert.equal((await route()).stats[3].visits, 0)
    await fly(visitor, 10000, () => buy(owner, 1))
    assert.deepEqual((await route()).stats[3], { visits: 1, units: 240, week: 0 })
    await fly(visitor, 60000)
    await fly('c', 100000)
    const snapshot = await route()
    assert.deepEqual(snapshot.stats[3], { visits: 2, units: 840, week: 0 })
    assert.equal(snapshot.buildings[0].level, 2)
    const claimOwner = await openGame(db, owner)
    const claim = () => change(owner, { kind: 'collect', track: 0 }, claimOwner.version)
    const attempts = await Promise.allSettled([claim(), claim()])
    assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1)
    assert.equal((await openGame(db, owner)).profile.units, claimOwner.profile.units + 840)
    await assert.rejects(change(owner, { kind: 'collect', track: 0 }), { status: 400 })
    await fly(visitor, 86401000)
    const second = await route()
    assert.deepEqual(second.stats[3], { visits: 3, units: 1440, week: 2 })
    assert.deepEqual(second.stats[0], { visits: 0, units: 0, week: 3 })
    assert.equal(second.buildings[0].lease, lease)
    const { version, profile } = await openGame(db, owner)
    const quote = resale(profile.lots[0], second.stats[3]).total
    const sell = { kind: 'sellLand', id: 3, level: 2, quote }
    const stale = resale(claimOwner.profile.lots[0], second.stats[3]).total
    assert.equal(stale - quote, 840)
    await assert.rejects(change(owner, { ...sell, quote: stale }), { status: 400 })
    const sold = await Promise.allSettled([change(owner, sell, version), change(owner, sell, version)])
    assert.equal(sold.filter((s) => s.status === 'fulfilled').length, 1)
    const cleared = await openGame(db, owner)
    assert.deepEqual(cleared.profile.lots, [])
    assert.equal(
      cleared.profile.units,
      claimOwner.profile.units + 2.5 * 10000 + 1440 + Math.floor(buildUnits(3, 0, 1, 2) * 0.75),
    )
    assert.deepEqual((await route()).stats[3], { week: 2, visits: 0, units: 0 })
    await assert.rejects(buy('d'), { status: 400 })
    const next = await buy('d', 0, 2)
    assert.notEqual(next.profile.lots[0].lease, lease)
    assert.deepEqual(next.port.stats[3], { week: 2, visits: 0, units: 0 })
    await assert.rejects(change('d', { kind: 'collect', track: 0 }), { status: 400 })
    await fly(visitor, 86501000, null, next.pilot)
    assert.equal((await route()).stats[3].visits, 0)
    await fly(visitor, 2 * 86400000 + 1000, null, next.pilot)
    assert.deepEqual((await route()).stats[3], { week: 3, visits: 1, units: 240 })
    clock = 10 * 86400000
    assert.deepEqual((await route()).stats[3], { week: 0, visits: 1, units: 240 })
    const collected = await change('d', { kind: 'collect', track: 0 })
    assert.equal(collected.profile.units, next.profile.units + 240)
    const build = (id) =>
      change(
        'd',
        { kind: 'build', id, level: 0, target: 10, quote: buildUnits(id, 0, 10) },
        collected.version,
      )
    const two = await Promise.allSettled([build(17), build(26)])
    assert.equal(two.filter((s) => s.status === 'fulfilled').length, 1)
    const full = await openGame(db, 'd')
    assert.equal(full.profile.lots.length, 2)
    assert.equal(full.profile.units, collected.profile.units - buildUnits(17, 0, 10))
    await assert.rejects(change('d', { kind: 'build', id: 35, level: 0, target: 1, quote: 60000 }), {
      status: 400,
    })
  }))

test('最远端交易、皮肤与昵称跨登录留存，排行榜不包含租期或余额', () =>
  withDatabase(async (db) => {
    const hooks = loadServerModules()
    const { openGame, play } = await import('../../server/minigame/store.ts')
    const { buildUnits, plotId, pilotName } = await import('../../src/lib/miniPort.ts')
    hooks.deregister()
    const col = db.collection('minigame_players')
    const account = 'station-owner'
    const { pilot } = await openGame(db, account)
    await openGame(db, 'viewer')
    await col.updateOne({ _id: account }, { $set: { 'profile.units': 8000000, 'scores.t3': 10002 } })
    const change = (version, change) => play(db, account, { op: 'change', version, change })
    await assert.rejects(change(0, { kind: 'outfit', index: 1 }), { status: 400 })
    await assert.rejects(change(0, { kind: 'ride', id: 'race' }), { status: 400 })
    await assert.rejects(change(0, { kind: 'callsign', choice: -1 }), { status: 400 })
    await change(0, { kind: 'skin', id: 'race' })
    await change(1, { kind: 'callsign', choice: 7 })
    const id = plotId(3, 500)
    const bought = await change(2, { kind: 'build', id, level: 0, target: 10, quote: buildUnits(id, 0, 10) })
    assert.equal(bought.port.buildings[0].name, pilotName(pilot, 7))
    const { profile } = await openGame(db, account)
    assert.equal(profile.skins.bike, 'race')
    assert.equal(profile.callsign, 7)
    const board = await play(db, 'viewer', { op: 'leaderboard', track: 3 })
    assert.deepEqual(board.leaders, [
      {
        pilot,
        name: pilotName(pilot, 7),
        meters: 10002,
        stations: [{ id, level: 10 }],
        look: { head: 'polar', body: 'polar', back: 'polar', scene: 'polar' },
        ride: 'race',
      },
    ])
    const owned = ['duck/sprout/solar', 'dragon/rally/sunwing', 'eclipse/sprout/solar']
    await col.updateOne(
      { _id: account },
      { $set: { 'profile.album.keys': owned, 'profile.album.meters': 2200 } },
    )
    const leader = async () => (await play(db, 'viewer', { op: 'leaderboard', track: 3 })).leaders[0]
    assert.deepEqual((await leader()).look, {
      head: 'dragon',
      body: 'rally',
      back: 'sunwing',
      scene: 'tide',
    })
    await col.updateOne({ _id: account }, { $set: { 'profile.album.sold': [owned[1]] } })
    const next = await leader()
    assert.equal(next.look.head, 'eclipse')
    assert.doesNotMatch(JSON.stringify(next), /lease|claimed|sold|keys|units|rally|sunwing/)
    const key = 'lion/eclipse/sunwing'
    await col.updateOne(
      { _id: 'viewer' },
      { $set: { 'profile.album.keys': [key], 'profile.album.worn': key } },
    )
    const { ticket } = await play(db, 'viewer', {
      op: 'start',
      track: 3,
      rules: 'kit',
      version: 0,
    })
    assert.equal(ticket.loadout.buildings[0].id, id)
    assert.equal(ticket.loadout.buildings[0].name, pilotName(pilot, 7))
  }))

test('云端校验起飞门槛和道具，重复购买、开局、回收与扩容只生效一次', () =>
  withDatabase(async (db) => {
    const hooks = loadServerModules()
    const { openGame, play } = await import('../../server/minigame/store.ts')
    hooks.deregister()
    const col = db.collection('minigame_players'),
      id = 'shopper'
    await openGame(db, id, 0)
    await col.updateOne({ _id: id }, { $set: { 'profile.units': 30000 } })
    const start = (version, params = {}) =>
      play(db, id, { op: 'start', version, track: 0, rules: 'kit', ...params }, 200)
    const buy = (version, change) => play(db, id, { op: 'change', version, change }, 20100)
    const race = async (fn) => {
      const both = await Promise.allSettled([fn(), fn()])
      assert.equal(both.filter((r) => r.status === 'fulfilled').length, 1)
      assert.equal(both.find((r) => r.status === 'rejected').reason.status, 409)
      return both.find((r) => r.status === 'fulfilled').value
    }
    await assert.rejects(start(0, { starter: 'rush' }), { status: 400 })
    await assert.rejects(start(0, { rules: 'gear', starter: 'rush' }), { status: 400 })
    await assert.rejects(start(0, { track: 3, gearValue: 1e12, kit: ['boost'] }), { status: 400 })
    const first = await race(() => buy(0, { kind: 'supply', action: 'buy', id: 'boost', price: 0 }))
    assert.equal(first.profile.units, 25000)
    // Hand-cast tools are retired. A 1.8 client buys the launch shield instead.
    await assert.rejects(buy(1, { kind: 'supply', action: 'buy', id: 'shield' }), { status: 400 })
    await buy(1, { kind: 'supply', action: 'buy', id: 'armor' })
    await assert.rejects(start(2, { track: 2 }), { status: 400 })
    const launch = await race(() => start(2, { kit: ['wing'], perks: { miles: 900 } }))
    assert.deepEqual(launch.ticket.loadout.kit, ['boost', 'armor'])
    assert.deepEqual(launch.ticket.loadout.perks, {})
    assert.equal(launch.ticket.loadout.rogue, undefined)
    assert.deepEqual(launch.profile.kit, { stock: { boost: 0, armor: 0 }, packed: [] })
    assert.equal(launch.profile.units, 13000)
    await col.updateOne({ _id: id }, { $set: { 'flight.seed': 2 } })
    const end = (actions) =>
      play(
        db,
        id,
        {
          op: 'segment',
          segment: {
            id: launch.ticket.id,
            from: 0,
            ticks: 527,
            mode: 'extract',
            edges: edges.filter((e) => e < 527),
            actions,
          },
        },
        20000,
      )
    await assert.rejects(end([[0, 'tool', 'magnet']]), { status: 400 })
    await assert.rejects(end([[0, 'tool', 'shield']]), { status: 400 })
    // The launch shield protects the same 1.8 route as the old hand-cast one.
    const done = await end([])
    assert.deepEqual(done.profile.vault.stock, { bell: 1, compass: 1 })
    const sale = await race(() =>
      buy(4, { kind: 'vault', command: { action: 'sell', id: 'bell', price: 99999 } }),
    )
    assert.equal(sale.profile.units, done.profile.units + 840)
    await assert.rejects(buy(5, { kind: 'vault', command: { action: 'expand', quote: 0 } }), { status: 400 })
    const more = await race(() => buy(5, { kind: 'vault', command: { action: 'expand', quote: 5000 } }))
    assert.equal(more.profile.vault.slots, 4)
    assert.equal(more.profile.units, sale.profile.units - 5000)
  }))

test('调参接口校验后台登录、独立发布权限、完整数值和版本，微信只收到数值', () =>
  withDatabase(async (db) => {
    useDb(db)
    const previous = process.env.ADMIN_MINIGAME_TOKEN
    const cdk = process.env.ADMIN_CDK_TOKEN
    const key = crypto.randomUUID()
    const url = 'https://localhost/api/admin/minigame-balance'
    const headers = { Authorization: 'Bearer ' + adminExpectedToken() }
    const post = (values, token = key) =>
      settings.POST(
        new Request(url, {
          method: 'POST',
          headers: { ...headers, 'content-type': 'application/json', 'x-balance-token': token },
          body: JSON.stringify({ values, expected: 0, note: '临时库测试' }),
        }),
      )
    const values = { ...baseline, initial: 1.0123 }
    try {
      delete process.env.ADMIN_MINIGAME_TOKEN
      delete process.env.ADMIN_CDK_TOKEN
      assert.equal((await settings.GET(new Request(url))).status, 401)
      assert.equal((await post(values)).status, 503)
      process.env.ADMIN_CDK_TOKEN = crypto.randomUUID()
      assert.equal((await (await settings.GET(new Request(url, { headers }))).json()).mode, 'cdk')
      process.env.ADMIN_MINIGAME_TOKEN = key
      assert.equal((await post(values, process.env.ADMIN_CDK_TOKEN)).status, 403)
      assert.equal((await post({ initial: 50 })).status, 400)
      assert.equal((await post({ ...values, oddsSSR: 99 })).status, 400)
      const result = await post(values)
      assert.equal(result.status, 200)
      assert.equal(result.headers.get('cache-control'), 'private, no-store')
      const { history, mode } = await result.json()
      assert.equal(mode, 'dedicated')
      assert.deepEqual(
        history.map((p) => p.revision),
        [1, 0],
      )
      assert.equal(history[0].changes, 1)
      assert.equal((await post(values)).status, 409)
      const session = await POST(
        new Request('https://localhost/api/minigame/wechat', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-mini-income': '1' },
          body: JSON.stringify({ op: 'login', code: 'settings-demo' }),
        }),
      )
      const data = await session.json()
      assert.equal(session.status, 200)
      assert.equal(data.profile.units, 10123)
      assert.deepEqual(data.balance, { values, revision: 1 })
      const legacy = await POST(
        new Request('https://localhost/api/minigame/wechat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ op: 'login', code: 'settings-old' }),
        }),
      )
      const { balance: old } = await legacy.json()
      assert.deepEqual(
        [
          old.values.pass1,
          old.values.sellSSR,
          old.values.price_leaf,
          old.values.daily_leaf,
          old.values.reward0,
          old.values.buySSR,
        ],
        [0.024, 2, 0.032, 0.024, 0.4, 30],
      )
      assert.equal(JSON.stringify(data).includes(key), false)
      assert.equal(JSON.stringify(data).includes('临时库测试'), false)
    } finally {
      if (previous === undefined) delete process.env.ADMIN_MINIGAME_TOKEN
      else process.env.ADMIN_MINIGAME_TOKEN = previous
      if (cdk === undefined) delete process.env.ADMIN_CDK_TOKEN
      else process.env.ADMIN_CDK_TOKEN = cdk
    }
  }))

test('双端账号独立，签名同步、跨端展示、运营查询和撤回均不泄露登录资料', () =>
  withDatabase(async (db) => {
    useDb(db)
    const post = async (route, body, token, status = 200) => {
      const res = await route(
        new Request('https://localhost/api/minigame/' + (route === POST ? 'wechat' : 'douyin'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
          body: JSON.stringify(body),
        }),
      )
      const data = await res.json()
      assert.equal(res.status, status, data.error)
      assert.doesNotMatch(
        JSON.stringify(data),
        /test-openid|test-signing|session_key|rawData|signature|anonymousCode|gender|province/,
      )
      return data
    }
    const code = 'same-profile'
    const sign = (data) => {
      const rawData = JSON.stringify({ ...data, province: 'not-saved', gender: 0 })
      return {
        rawData,
        signature: createHash('sha1')
          .update(rawData + 'test-signing-key-' + code)
          .digest('hex'),
      }
    }
    const wx = await post(POST, { op: 'login', code })
    const tt = await post(douyin, { op: 'login', code })
    assert.notEqual(wx.pilot, tt.pilot)
    assert.equal(tt.identity, undefined)
    assert.equal((await post(douyin, { op: 'login', code })).pilot, tt.pilot)
    assert.doesNotMatch(
      JSON.stringify(await db.collection('minigame_sessions').find().toArray()),
      /test-openid|test-signing/,
    )
    await post(douyin, { op: 'profile' }, wx.token, 401)
    await post(POST, { op: 'profile' }, tt.token, 401)
    const players = db.collection('minigame_players')
    await players.updateOne(
      { pilot: tt.pilot },
      { $set: { 'scores.t0': 650, 'profile.lots': [{ id: 3, level: 1, claimed: 0 }] } },
    )
    const change = (proof, status = 200) => post(douyin, { op: 'identity', proof }, tt.token, status)
    const avatarUrl = 'https://p3.douyinpic.com/avatar.jpg'
    const proof = sign({ nickName: '纸飞机', avatarUrl })
    await change({ ...proof, rawData: proof.rawData.replace('纸飞机', '冒名') }, 403)
    await change({ nickName: '错误', avatarUrl }, 400)
    await change(sign({ nickName: '抖音用户', avatarUrl }), 422)
    await change(sign({ nickName: '错误', avatarUrl: 'https://p3.douyinpic.com.example.org/abc' }), 422)
    assert.equal((await post(douyin, { op: 'profile' }, tt.token)).identity, undefined)
    const published = await change(proof)
    assert.deepEqual(published.identity, { name: '纸飞机', avatarUrl })
    assert.equal(published.version, tt.version)
    const me = await post(
      POST,
      {
        op: 'identity',
        proof: sign({ nickName: '橘子', avatarUrl: 'https://thirdwx.qlogo.cn/mmopen/xyz/132' }),
      },
      wx.token,
    )
    assert.equal(me.identity.name, '橘子')
    const wxProof = sign({ nickName: '橘子', avatarUrl: 'https://thirdwx.qlogo.cn/mmopen/xyz/132' })
    await post(POST, { op: 'identity', proof: null }, wx.token)
    const relogin = await post(POST, { op: 'login', code })
    assert.equal(relogin.identityRemoved, true)
    const stale = await post(POST, { op: 'identity', proof: wxProof, atLogin: true }, wx.token)
    assert.equal(stale.identity, undefined)
    const manual = await post(POST, { op: 'identity', proof: wxProof }, relogin.token)
    assert.equal(manual.identity.name, '橘子')
    assert.equal(manual.identityRemoved, undefined)
    const board = () => post(POST, { op: 'leaderboard', track: 0 }, wx.token)
    assert.equal((await board()).leaders[0].avatarUrl, avatarUrl)
    const port = await post(POST, { op: 'port', track: 0 }, wx.token)
    assert.equal(port.port.buildings[0].name, '纸飞机')
    assert.equal(port.port.buildings[0].avatarUrl, avatarUrl)
    const start = { op: 'start', rules: 'kit', track: 0, version: 0, balanceRevision: 0 }
    const flight = await post(POST, { ...start, launch: 'lost-reply' }, wx.token)
    assert.equal(flight.ticket.loadout.buildings[0].name, '纸飞机')
    assert.equal(flight.ticket.loadout.buildings[0].avatarUrl, avatarUrl)
    const resume = async () =>
      (await post(POST, { op: 'profile', launch: 'lost-reply' }, wx.token)).ticket.loadout.buildings[0]
    assert.equal((await resume()).avatarUrl, avatarUrl)
    await post(douyin, start, tt.token)
    const audits = await db.collection('game_run_logs').find().toArray()
    assert.doesNotMatch(JSON.stringify(audits), /avatarUrl|纸飞机|橘子/)
    assert.doesNotMatch(
      JSON.stringify((await players.findOne({ pilot: wx.pilot })).flight),
      /avatarUrl|纸飞机/,
    )
    const query = { q: '纸飞' }
    assert.equal((await miniPlayers(query)).total, 0)
    const page = await miniPlayers(query, new Date(), 'douyin')
    assert.equal(page.douyin[0].avatarUrl, avatarUrl)
    const games = await gameLogs({ ...query, source: 'douyin' })
    assert.equal(games.total, 1)
    assert.equal(games.rows[0].name, '纸飞机')
    assert.equal(games.rows[0].userId, 'tt:' + tt.pilot)
    assert.equal(games.rows[0].avatarUrl, avatarUrl)
    assert.equal((await gameLogs({ source: 'web' })).total, 0)
    assert.equal((await gameLogs({ source: 'wechat' })).rows[0].name, '橘子')
    assert.doesNotMatch(
      JSON.stringify([games, page]),
      /test-openid|test-signing|sealed|rawData|province|signature/,
    )
    const deleted = await change(null)
    assert.equal(deleted.identity, undefined)
    assert.equal((await resume()).avatarUrl, undefined)
    assert.equal(deleted.pilot, tt.pilot)
    assert.equal(deleted.version, 1)
    assert.equal((await board()).leaders[0].name, '未授权玩家')
    assert.equal((await board()).leaders[0].avatarUrl, undefined)
    assert.equal((await gameLogs(query)).total, 0)
    assert.equal((await gameLogs({ source: 'douyin' })).rows[0].name, '#' + tt.pilot)
    assert.equal((await post(douyin, { op: 'login', code })).identity, undefined)
  }))

test('微信成品包分享卡、冷启动拜师、空码登录、老玩家确认与热启动', () =>
  withDatabase(async (db) => {
    useDb(db)
    let share
    const start = (user, query) => {
      let active
      const calls = []
      const wx = {
        getLaunchOptionsSync: () => ({ query }),
        login: ({ success }) => success({ code: user }),
        shareAppMessage: (options) => {
          share = options.query
        },
        request({ url, header, data, success }) {
          calls.push(structuredClone(data))
          active = (async () => {
            const response = await POST(
              new Request(url, {
                method: 'POST',
                headers: header,
                body: JSON.stringify(data),
              }),
            )
            const result = await response.json()
            assert.equal(response.status, 200, result.error)
            success({ statusCode: 200, data: result })
          })()
        },
      }
      const g = simulate('wechat', { width: 568, wx })
      const wait = async () => {
        await new Promise((resolve) => setImmediate(resolve))
        await active
        await new Promise((resolve) => setImmediate(resolve))
        g.step(20)
      }
      const tap = async (label) => {
        g.tap(label)
        await wait()
      }
      return { g, wait, tap, calls }
    }
    const master = start('teacher-01')
    await master.tap('微信登录')
    assert.ok(master.g.labels.has('有邀请码吗？'))
    assert.ok(!master.g.labels.has('退格') && !master.g.labels.has('1'))
    assert.equal(master.calls.length, 0)
    await master.tap('没有，直接登录')
    assert.equal(master.calls[0].apprenticeCode, undefined)
    await master.tap('展柜')
    await master.tap('徒弟')
    await master.tap('邀请码')
    await master.tap('分享邀请卡')
    assert.match(share, /^apprentice=\d{8}$/)
    const query = Object.fromEntries(new URLSearchParams(share))
    const child = start('student-01', query)
    assert.equal(child.calls.length, 0)
    assert.ok(![...child.g.labels.keys()].some((s) => /拜师|仅登录/.test(s)))
    await child.tap('微信登录')
    assert.equal(child.calls.length, 0)
    assert.equal(child.g.labels.has('有邀请码吗？'), false)
    await child.tap('确认登录')
    assert.equal(child.calls[0].apprenticeCode, query.apprentice)
    assert.ok(child.g.labels.has('拜师成功'))
    await child.tap('知道了')
    await child.tap('师承')
    assert.ok(child.g.labels.has('师承 · 我在第 2 代'))
    const skip = start('student-02', query)
    await skip.tap('微信登录')
    await skip.tap('清空')
    await skip.tap('直接登录')
    assert.equal(skip.calls[0].apprenticeCode, undefined)
    const old = start('student-02', query)
    await old.tap('微信登录')
    await old.tap('确认登录')
    assert.ok(old.g.labels.has('确认拜师'))
    await old.tap('拒绝')
    assert.ok(old.g.labels.has('暂无师傅'))
    const hot = start('student-02')
    await hot.tap('微信登录')
    await hot.tap('没有，直接登录')
    hot.g.events.onHide()
    hot.g.events.onShow({ query })
    await hot.wait()
    assert.equal(hot.calls.at(-1).command.action, 'preview')
    await hot.tap('接受拜师')
    assert.ok(hot.g.labels.has('拜师成功'))
    await hot.tap('知道了')
    await hot.tap('详情')
    assert.ok(hot.g.labels.has('还需 30 天可解除'))
    assert.ok(!hot.g.labels.has('确认解除'))
    const manual = start('student-03')
    await manual.tap('微信登录')
    await manual.tap('有，去填写')
    assert.ok(manual.g.labels.has('1'))
    assert.equal(manual.calls.length, 0)
    for (const digit of query.apprentice) await manual.tap(digit)
    await manual.tap('退格')
    assert.ok(!manual.g.labels.has('确认登录'))
    await manual.tap(query.apprentice.at(-1))
    await manual.tap('确认登录')
    assert.ok(manual.g.labels.has('拜师成功'))
    assert.equal(await db.collection('minigame_players').countDocuments({ mentor: { $exists: true } }), 3)
  }))
