import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'
import { simulate } from './host.mjs'

const hooks = loadServerModules()
const {
  baseline,
  fields,
  validateBalance,
  withBalance,
  rule,
  distribution,
  setClientBalance,
  currentBalance,
  factory,
} = await import('../../src/lib/miniBalance.ts')
const { fresh, changeInventory, payout, chestBonus, flightLoadout, preparedRun } = await import(
  '../../src/lib/miniGame.ts'
)
const { appraisal, RELICS } = await import('../../src/lib/treasures.ts')
const { RIDES } = await import('../../src/lib/jetMounts.ts')
const { canLaunch, supplyIds, supplies } = await import('../../src/lib/miniKit.ts')
const { runeMeters, worldSpeed, steer } = await import('../../src/lib/jetRun.ts')
const { buildUnits, resale, visitorReward } = await import('../../src/lib/miniPort.ts')
const { ability } = await import('../../src/lib/miniPerks.ts')
const { CARDS } = await import('../../src/lib/starBeast.ts')
const { nextPackDistance, albumSet, availablePacks, openPacks, scenes, sceneGoal, sceneOpen, preserveUnlocks } =
  await import('../../src/lib/miniAlbum.ts')
const { advanceHunt, makeCache } = await import('../../src/lib/jetLoot.ts')
const { applyAction } = await import('../../src/lib/jetSkills.ts')
hooks.deregister()
test('数值目录完整、默认掉落分布一致，拒绝越界、非法精度和互相矛盾的配置', () => {
  assert.equal(validateBalance(baseline), undefined)
  assert.equal(fields.length, Object.keys(baseline).length)
  for (const id of supplyIds) assert.ok(supplies[id].price > 0)
  for (const id of RELICS) assert.ok(appraisal(id).price > 0 && appraisal(id).daily > 0)
  for (const r of RIDES.filter((r) => r.price)) assert.equal(rule('skin_' + r.id), r.price)
  for (const card of CARDS.filter((c) => c.slot !== 'scene' && c.tier !== 'N'))
    assert.ok(ability(card).value > 0)
  for (const f of fields) assert.ok(validateBalance({ [f.key]: f.min - f.step }))
  for (const v of [
    { test: 1 },
    { initial: null },
    { coin: 1e-5 },
    { coin: Infinity },
    { sellR: 100 },
    { oddsR: 100 },
    { guardRed: 999 },
    { cost3: 1 },
    { charge: 0 },
    { bag: 7 },
    { pack: 0 },
    { capacity: 0 },
  ])
    assert.ok(validateBalance(v))
  for (let d = 0; d <= 10; d++) {
    const guard = distribution(true, d),
      normal = distribution(false, d)
    assert.equal(guard.green, 0)
    assert.equal(normal.green, 1000 - (335 + d * 20) - 1 - Math.floor(d / 5))
  }
})
test('云端参数整理成与默认值相同的结构，同一修订号只整理一次', () => {
  // The decoded reply object is slow to read on iPhone. The game keeps its own copy.
  const reply = { revision: 7, values: { ...baseline, coin: 0.0031, incomePct: 80, unknown: 5, bag: 'x' } }
  delete reply.values.rowGap
  setClientBalance(reply)
  const first = currentBalance()
  assert.notEqual(first.values, reply.values)
  assert.ok(Object.isFrozen(first.values))
  assert.equal(first.revision, 7)
  assert.equal(rule('coin'), 0.0031)
  assert.equal(rule('incomePct'), 80)
  assert.equal(rule('rowGap'), baseline.rowGap)
  assert.equal(rule('bag'), baseline.bag)
  assert.equal(first.values.unknown, undefined)
  assert.deepEqual(Object.keys(first.values).sort(), Object.keys(baseline).sort())
  // Every reply repeats the publication. Reuse the copy, and the vault's sort cache with it.
  setClientBalance(structuredClone(reply))
  assert.equal(currentBalance(), first)
  // A ticket for an older flight carries the same revision with incomePct filled in.
  setClientBalance({ revision: 7, values: { ...reply.values, incomePct: 100 } })
  assert.notEqual(currentBalance(), first)
  assert.equal(rule('incomePct'), 100)
  setClientBalance({ revision: 8, values: { coin: 0.005 } })
  assert.equal(rule('coin'), 0.005)
  assert.equal(rule('incomePct'), baseline.incomePct)
  setClientBalance()
  assert.equal(currentBalance(), factory)
  assert.equal(rule('coin'), baseline.coin)
})

test('调高里程门槛后保留已得卡包，剩余距离对应下一次实际发包', () => {
  const a = fresh().album
  a.meters = 1800
  preserveUnlocks(a)
  withBalance({ revision: 2, values: { pack: 2000 } }, () => {
    const remaining = nextPackDistance(a)
    assert.equal(availablePacks(a), 3)
    a.meters += remaining - 1
    assert.equal(availablePacks(a), 3)
    a.meters++
    assert.equal(availablePacks(a), 4)
  })
})
test('运营调参同时改变库存、卡包、估价、龙骑和飞行，并在计算后恢复默认值', () => {
  const values = {
    initial: 16,
    tool_boost: 0.0003,
    boost: 5,
    gate1: 0.0003,
    pace1: 157,
    reward1: 3,
    meter: 0.02,
    coin: 0.01,
    pack: 10,
    oddsR: 0,
    oddsSSR: 100,
    oddsSR: 0,
    rideChance: 100,
    skin_race: 2,
    price_rose: 6.1,
    pass1: 0.12,
    land9: 2,
    landSale: 70,
    firstExit: 40,
    firstRandom: 1,
    rune6: 122,
    chestMax: 8,
    chestStep: 180,
    skill_mech: 199,
    charge: 21,
  }
  assert.equal(validateBalance(values), undefined)
  withBalance({ revision: 1, values }, () => {
    const p = fresh()
    assert.equal(p.units, 160000)
    assert.ok(canLaunch(p, 1))
    assert.equal(changeInventory(p, { kind: 'supply', action: 'buy', id: 'boost' }, 0), undefined)
    assert.equal(canLaunch(p, 1), undefined)
    assert.equal(p.units, 159997)
    const load = flightLoadout(p, [], p.kit.packed)
    const s = preparedRun(1, 1, load)
    assert.equal(s.powerUntil, 300)
    assert.equal(s.hunt.exit, 40)
    assert.equal(worldSpeed(s), 157 * 1.19)
    assert.equal(runeMeters(s, 6), 122)
    assert.equal(payout(100, 10, 1, load), 25200)
    assert.equal(chestBonus(1300), 3.2)
    s.mounted = true
    s.model = 'mech'
    s.energy = 21
    assert.equal(applyAction(s, [0, 'skill']), true)
    assert.equal(s.skillUntil, 200)
    assert.equal(
      changeInventory(p, { kind: 'open', count: 1 }, 0, () => 0),
      undefined,
    )
    assert.equal(albumSet(p.album.keys[0]).tier, 'SSR')
    assert.equal(p.rides.length, 1)
    p.album.meters = 50
    assert.equal(availablePacks(p.album), 6)
    assert.equal(appraisal('rose').price, 24400)
    assert.equal(visitorReward(1), 480)
    assert.equal(buildUnits(8, 0, 1), 20000)
    assert.equal(resale({ id: 8, level: 1, claimed: 0 }).total, 14000)
  })
  assert.equal(fresh().units, 0)
  assert.equal(appraisal('rose').price, 200000)
  assert.throws(() =>
    withBalance({ revision: 2, values }, () => {
      throw Error()
    }),
  )
  assert.equal(rule('pack'), 1000)
})
test('SR 和 SSR 保底按连续未出包数触发，不依赖随机数', () => {
  withBalance(
    {
      revision: 3,
      values: { welcome: 8, pitySR: 3, pitySSR: 5, oddsR: 100, oddsSR: 0, oddsSSR: 0 },
    },
    () => {
      const a = fresh().album
      for (let i = 0; i < 2; i++) {
        assert.equal(openPacks(a, 1, () => 0), undefined)
        assert.equal(albumSet(a.keys.at(-1)).tier, 'R')
      }
      assert.equal(openPacks(a, 1, () => 0), undefined)
      assert.equal(albumSet(a.keys.at(-1)).tier, 'SR')
      assert.equal(a.srPity, 0)
      assert.equal(a.ssrPity, 3)
    },
  )
  withBalance(
    {
      revision: 4,
      values: { welcome: 8, pitySR: 100, pitySSR: 3, oddsR: 100, oddsSR: 0, oddsSSR: 0 },
    },
    () => {
      const a = fresh().album
      for (let i = 0; i < 2; i++) assert.equal(openPacks(a, 1, () => 0), undefined)
      assert.equal(openPacks(a, 1, () => 0), undefined)
      assert.equal(albumSet(a.keys.at(-1)).tier, 'SSR')
      assert.equal(a.srPity, 0)
      assert.equal(a.ssrPity, 0)
    },
  )
})
test('微信端加载云端价格，过期报价只刷新，用户重新点击才购买', async () => {
  const calls = []
  const wx = {
    login({ success }) {
      success({ code: 'sample' })
    },
    request({ data, success }) {
      calls.push(data)
      if (data.op === 'change' && data.balanceRevision === 1)
        return success({ statusCode: 412, data: { error: '价格已更新' } })
      const profile = fresh()
      profile.units = 10000
      const rev = data.op === 'login' ? 1 : 2
      success({
        statusCode: 200,
        data: {
          profile,
          pilot: '01ABCD',
          now: 5,
          token: 'a',
          version: 0,
          balance: { revision: rev, values: { tool_boost: rev === 1 ? 0.23 : 0.47 } },
        },
      })
    },
  }
  const game = simulate('wechat', { wx })
  const turn = async () => {
    await new Promise((resolve) => setImmediate(resolve))
    game.step(0)
  }
  game.tap('微信登录')
  game.tap('没有，直接登录')
  await turn()
  game.tap('道具商店')
  game.tap('购买  0.23')
  await turn()
  assert.ok(game.labels.has('购买  0.47'))
  assert.deepEqual(
    calls.map((x) => x.op),
    ['login', 'change', 'profile'],
  )
  game.tap('购买  0.47')
  await turn()
  assert.equal(calls.at(-1).balanceRevision, 2)
})

test('单件部件、背景、宝物权重、龙骑操控独立生效，调高解锁要求不回收背景', () => {
  const scene = scenes.findIndex((c, i) => c.tier !== 'N' && i > 0)
  const card = CARDS.find((c) => c.tier !== 'N' && c.slot === 'head')
  const previous = ability(card)
  const a = fresh().album
  const green = { variant_leaf: 0, variant_bottle: 0, variant_cog: 0, variant_acorn: 0, variant_kite: 0 }
  // Green also holds three gear relics. All nine must not be switched off together.
  const gear = { variant_crest1: 0, variant_mail1: 0, variant_sack1: 0 }
  assert.equal(validateBalance({ ...green, variant_sprig: 0 }), undefined)
  assert.ok(validateBalance({ ...green, ...gear, variant_sprig: 0 }))
  const values = {
    ...green,
    ['scene_' + scenes[scene].skin]: 0,
    ['part_' + card.id]: 200,
    blinkCooldown: 600,
    cacheOffset: 0,
  }
  assert.equal(validateBalance(values), undefined)
  withBalance({ revision: 7, values }, () => {
    assert.equal(sceneGoal(scene), 0)
    assert.equal(ability(card).value, previous.value * 2)
    preserveUnlocks(a)
    const s = preparedRun(1, 0, { perks: {}, kit: [], buildings: [] })
    s.tick = 1
    s.gates[0].cache = { ...makeCache(4, 0, 0, 86, s.y), roll: 600 }
    advanceHunt(s, 86, false)
    assert.deepEqual(s.hunt.bag, ['sprig'])
    s.mounted = true
    s.model = 'blink'
    steer(s, true)
    assert.equal(s.stroke, 1)
    steer(s, false)
    s.tick = 5
    steer(s, true)
    assert.equal(s.stroke, 1)
  })
  assert.equal(ability(card).value, previous.value)
  assert.ok(sceneGoal(scene) > 0)
  assert.ok(sceneOpen(a, scene))
})
