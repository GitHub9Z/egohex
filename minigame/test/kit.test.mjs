import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'
import { simulate } from './host.mjs'

const hooks = loadServerModules()
const { fresh, changeInventory, flightLoadout, normalizeProfile, preparedRun, payout } = await import(
  '../../src/lib/miniGame.ts'
)
const { canLaunch, spendKit, gearValue, gearStats, returnGear, supplies, supplyIds, RETIRED } = await import(
  '../../src/lib/miniKit.ts'
)
const { sparkUnits } = await import('../../src/lib/miniBalance.ts')
const supplyPrice = (id) => sparkUnits('tool_' + id)
const { capacity, slotCost, exhibit } = await import('../../src/lib/miniVault.ts')
const { RELICS, appraisal, cargoValue, vaultYield } = await import('../../src/lib/treasures.ts')
const { replaySegment, advance, PILOT_X } = await import('../../src/lib/jetRun.ts')
const { applyAction } = await import('../../src/lib/jetSkills.ts')
const { rule } = await import('../../src/lib/miniBalance.ts')
hooks.deregister()

test('购买按目录扣费，携带上限六件，同类装备只带一件，撤离带回装备，旧道具退款', () => {
  const p = fresh()
  const act = (id, action = 'buy') => changeInventory(p, { kind: 'supply', id, action, price: -1 }, 1)
  assert.equal(act('fake'), '无效道具')
  assert.equal(act('magnet'), '无效道具')
  assert.equal(act('armor', 'pack'), '请先购买')
  assert.equal(act('boost'), '火花不足')
  assert.equal(canLaunch(p, 0), undefined)
  for (const t of [1, 2, 3]) assert.equal(canLaunch(p, t), '装备价值不足')
  for (const t of [-1, 4, 1.5, '1']) assert.equal(canLaunch(p, t), '无效航线')
  p.units = 1e8
  for (const k of supplyIds) assert.equal(act(k), undefined)
  assert.equal(p.units, 1e8 - supplyIds.reduce((n, id) => n + supplies[id].price, 0))
  // Purchases pack themselves until the loadout is full.
  assert.deepEqual(p.kit.packed, ['radar', 'boost', 'lens', 'core', 'armor', 'wing'])
  assert.equal(act('revive', 'pack'), '最多携带 6 件')
  assert.equal(act('helm1', 'pack'), '最多携带 6 件')
  for (const id of ['radar', 'lens', 'wing']) assert.equal(act(id, 'unpack'), undefined)
  assert.equal(act('helm1', 'pack'), undefined)
  // Another helmet replaces the first one instead of taking a place.
  assert.equal(act('helm4', 'pack'), undefined)
  assert.equal(act('vest5', 'pack'), undefined)
  assert.equal(act('pack3', 'pack'), undefined)
  assert.deepEqual(p.kit.packed, ['boost', 'core', 'armor', 'helm4', 'vest5', 'pack3'])
  assert.equal(act('helm4', 'pack'), '已携带')
  // 0.5 + 1.2 + 1.2 + 5 + 9 + 2.4 sparks clear the hardest route.
  assert.equal(gearValue(p), 193000)
  assert.equal(canLaunch(p, 3), undefined)
  const kit = spendKit(p)
  assert.deepEqual(p.kit.packed, [])
  assert.equal(p.kit.stock.helm4, 0)
  assert.deepEqual(gearStats(kit), { hp: 65, armor: 35, cap: 5, carried: 3 })
  assert.deepEqual(returnGear(p, kit), ['helm4', 'vest5', 'pack3'])
  assert.deepEqual(p.kit.packed, ['helm4', 'vest5', 'pack3'])
  assert.equal(p.kit.stock.helm4, 1)
  assert.equal(p.kit.stock.boost, 0)
  assert.deepEqual(flightLoadout(fresh(), [], ['radar', 'core', 'lens', 'wing']).perks, {
    loot: 12,
    charge: 30,
    aim: 3,
    miles: 20,
  })
  p.kit.packed = ['helm2', 'helm4']
  p.kit.stock.helm2 = 1
  assert.equal(canLaunch(p, 0), '同类装备只能携带一件')
  p.kit.packed = ['boost', 'boost']
  assert.equal(canLaunch(p, 0), '道具库存异常')
  // Retired hand-cast tools are refunded once at the current price.
  const old = fresh()
  old.kit.stock = { magnet: 2, shield: 1, boost: 1 }
  old.kit.packed = ['magnet', 'boost']
  normalizeProfile(old)
  assert.equal(old.units, 2 * supplyPrice('magnet') + supplyPrice('shield'))
  assert.deepEqual(old.kit, { stock: { boost: 1 }, packed: ['boost'] })
  normalizeProfile(old)
  assert.equal(old.units, 2 * supplyPrice('magnet') + supplyPrice('shield'))
})
test('自动与手动效果按开局清单回放，拒绝伪造、叠加与重复使用', () => {
  const run = (kit) => preparedRun(44, 0, { perks: {}, buildings: [], kit })
  const s = run(['armor', 'boost', 'shield', 'rush'])
  assert.ok(s.shield)
  assert.equal(s.power, 'rush')
  assert.equal(applyAction(s, [0, 'tool', 'rush']), false)
  assert.equal(applyAction(s, [0, 'tool', 'shield']), false)
  s.pickups.unshift({ x: PILOT_X + 2, y: s.y, power: 'magnet', mount: false, taken: 0 })
  advance(s, false)
  assert.equal(s.power, 'rush')
  // Hand-cast tools are retired, but flights from 1.8 clients still replay them.
  for (const id of RETIRED) {
    const action = [0, 'tool', id]
    const replay = (kit, actions) =>
      replaySegment(run(kit), { id: 'test', track: 0, ticks: 8, edges: [], actions })
    assert.equal(replay([], [action]), null)
    assert.equal(replay([id], [action, [6, 'tool', id]]), null)
    const result = replay([id], [action])
    assert.deepEqual(result.tools, [])
    if (id === 'shield') assert.equal(result.shield, true)
    else assert.equal(result.power, id)
  }
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => payout(100, 50, i, { perks: {}, kit: [] })),
    [800, 1200, 1800, 2800],
  )
})

test('五色各九种，估价和日收益按单品区分，旧收益在换展和取下后保留', () => {
  assert.equal(RELICS.length, 45)
  for (const tier of '绿蓝紫金红') {
    const rows = RELICS.map(appraisal).filter((i) => i.tier === tier)
    assert.equal(rows.length, 9)
    for (const column of ['daily', 'price']) assert.equal(new Set(rows.map((i) => i[column])).size, 9)
    if (tier === '红') {
      assert.ok(rows.every((i) => i.price >= 100000))
      assert.ok(Math.max(...rows.map((i) => i.price)) > 100000)
    }
  }
  const p = fresh(),
    day = 86400000
  p.vault.stock = { rose: 2, sword: 1, key: 1, crown: 2, leaf: 2 }
  p.vault.shelf = ['leaf']
  assert.equal(exhibit(p, { action: 'best' }, day), undefined)
  assert.deepEqual(p.vault.shelf, ['rose', 'rose', 'sword'])
  assert.equal(vaultYield(p.vault, day, true).units, 240)
  assert.equal(exhibit(p, { action: 'sell', id: 'rose' }, day), '请先取下展品')
  assert.equal(exhibit(p, { action: 'remove', id: 'rose' }, day * 2), undefined)
  assert.equal(exhibit(p, { action: 'sell', id: 'rose' }, day * 2), undefined)
  assert.equal(p.units, 200000)
  assert.equal(p.vault.stock.rose, 1)
  assert.equal(exhibit(p, { action: 'remove', id: 'rose' }, day * 2), undefined)
  assert.equal(exhibit(p, { action: 'claim' }, day * 2), undefined)
  assert.equal(p.units, 200000 + 108000)
  assert.equal(exhibit(p, { action: 'claim' }, day * 2), '暂无收益')
  assert.equal(cargoValue(['rose', 'sword', 'sword']), 480000)
})

test('展示格逐格涨价，拒绝过期报价，扩容超过图鉴数量仍可展出多件同款', () => {
  const p = fresh()
  assert.equal(capacity(p.vault), 3)
  assert.equal(exhibit(p, { action: 'expand', quote: 5000 }, 0), '火花不足')
  p.units = 1e10
  p.vault.stock = { rose: 101 }
  for (let i = 0; i < 98; i++) {
    const quote = slotCost(p.vault),
      before = p.units
    assert.equal(exhibit(p, { action: 'expand', quote }, i), undefined)
    assert.equal(p.units, before - quote)
    assert.ok(slotCost(p.vault) > quote)
    assert.equal(exhibit(p, { action: 'expand', quote }, i), '展位价格已变化')
  }
  assert.equal(exhibit(p, { action: 'best' }, 100), undefined)
  assert.equal(p.vault.shelf.length, 101)
  assert.equal(vaultYield(p.vault, 100, true).daily, 4040000)
})

for (const target of ['wechat', 'douyin'])
  test(target + ' · 窄屏道具与展柜、起飞消耗、双指与音乐开关', () => {
    const g = simulate(target, {
      width: 568,
      stored: {
        units: 20000,
        vault: { at: 0, version: 0, accrued: 0, stock: { rose: 1, moon: 1 }, shelf: [] },
      },
    })
    if (target === 'wechat') g.tap('本机试玩')
    g.tapAt(517, 127)
    g.tap('装备不足 · 去备战')
    g.tap('探宝雷达')
    g.tap('购买  0.2')
    assert.equal(g.stored.units, 18000)
    assert.deepEqual(g.stored.kit.packed, ['radar'])
    g.tap('卸下')
    assert.deepEqual(g.stored.kit.packed, [])
    g.tap('携带')
    g.tapAt(30, 26)
    g.tapAt(324, 127)
    g.tap('展柜')
    g.tap('扩容 0.5')
    g.tap('取消')
    assert.equal(g.stored.units, 18000)
    g.tap('扩容 0.5')
    g.tap('确认扩容')
    g.tap('一键展出')
    assert.equal(g.stored.vault.slots, 4)
    assert.deepEqual(g.stored.vault.shelf, ['rose', 'moon'])
    assert.equal(g.stored.units, 13000)
    g.tapAt(30, 26)
    const plays = () => g.audio.filter((s) => s.endsWith('.mp3')).length
    assert.equal(plays(), 1)
    g.tapAt(264, 28)
    assert.equal(g.stored.music, false)
    g.events.onHide()
    g.events.onShow()
    assert.equal(plays(), 1)
    g.tapAt(264, 28)
    assert.equal(plays(), 2)
    g.events.onHide()
    g.events.onShow()
    assert.equal(plays(), 3)
    g.tap('起飞')
    assert.equal(g.stored.kit.stock.radar, 0)
    assert.deepEqual(g.stored.kit.packed, [])
    // The left finger asks for the ultimate, the right one holds the jet.
    g.events.onTouchStart({
      changedTouches: [
        { identifier: 2, clientX: 132, clientY: 332 },
        { identifier: 1, clientX: 465, clientY: 140 },
      ],
    })
    g.step()
    assert.ok(g.labels.has('骑上坐骑后才能释放大招'))
    assert.ok(g.labels.has('喷气') && g.labels.has('未骑乘'))
  })
