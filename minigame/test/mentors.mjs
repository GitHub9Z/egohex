import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'
import { withDatabase } from '../../tests/helpers/mongo.mjs'
import { edges } from './route.mjs'
const hooks = loadServerModules()
const { openGame, play } = await import('../../server/minigame/store.ts')
const { ensureMentorIndexes, contribute } = await import('../../server/minigame/mentors.ts')
const { ensureIncomeRevision, latest, publish } = await import('../../server/minigame/balance.ts')
const { withBalance } = await import('../../src/lib/miniBalance.ts')
const { payout, flightLoadout, fresh, chestBonus } = await import('../../src/lib/miniGame.ts')
hooks.deregister()

function scenario(title, run) {
  test(title, () =>
    withDatabase(async (db) => {
      await ensureMentorIndexes(db)
      const open = (account, code, platform = 'wechat', now = 1000) =>
        openGame(db, account, now, platform, code)
      const social = (id, command = { action: 'view' }, now = 1100) =>
        play(db, id, { op: 'mentors', command }, now)
      const board = async (id) => (await social(id)).mentors
      const code = async (id) => (await social(id, { action: 'code' })).mentors.code
      const join = (id, mentor) => social(id, { action: 'join', pilot: mentor.pilot, code: mentor.code })
      await run({ db, open, social, board, code, join })
    }),
  )
}
scenario(
  '邀请卡只自动绑定首次创建的账号，拒绝陈旧码、自邀、跨端和循环关系，解绑保留下级关系',
  async ({ open, board, social, code, join }) => {
    const root = await open('root')
    const a = await code('root')
    assert.match(a, /^\d{8}$/)
    assert.equal(a, await code('root'))
    const old = await open('old')
    const login = await open('old', a)
    assert.equal(login.mentors.offer.pilot, root.pilot)
    assert.equal((await board('old')).master, undefined)
    await assert.rejects(join('old', { pilot: old.pilot, code: a }), /重新确认/)
    const child = await open('child', a)
    assert.equal(child.mentors.master.pilot, root.pilot)
    const b = await code('child')
    const invite = await open('old', b)
    await join('old', invite.mentors.offer)
    assert.deepEqual(
      (await board('old')).ancestors.map((m) => m.pilot),
      [child.pilot, root.pilot],
    )
    await assert.rejects(join('old', login.mentors.offer), /已有师傅/)
    await assert.rejects(join('root', { pilot: old.pilot, code: await code('old') }), /循环/)
    await assert.rejects(join('root', { pilot: root.pilot, code: a }), /自己/)
    assert.match((await open('other', a, 'douyin')).mentorNotice, /同一平台/)
    assert.match((await open('late', a, 'wechat', 8 * 86400000)).mentorNotice, /过期/)
    const link = child.mentors.master.link
    await assert.rejects(social('old', { action: 'leave', link }), /关系已解除/)
    const until = 1000 + 30 * 86400000
    assert.equal(child.mentors.master.unlockAt, until)
    assert.equal((await board('root')).pupils[0].unlockAt, until)
    for (const id of ['child', 'root'])
      await assert.rejects(social(id, { action: 'leave', link, unlockAt: 0 }, until - 1), /30 天/)
    await social('child', { action: 'leave', link }, until)
    assert.equal((await board('old')).ancestors.length, 1)
    assert.equal((await board('root')).pupils.length, 0)
    await join('child', { code: a, pilot: root.pilot })
    await assert.rejects(social('root', { action: 'leave', link }), /关系已解除/)
    assert.equal((await board('root')).pupils.length, 1)
  },
)
scenario('定向邀请仅本人可拒绝或接受，不能重放，个人资料仅返回公开字段', async ({ open, board, social }) => {
  const host = await open('host'),
    guest = await open('guest')
  await open('outsider')
  const send = () => social('host', { action: 'invite', pilot: guest.pilot })
  await send()
  assert.equal((await open('guest')).invited, true)
  await assert.rejects(send(), /已发出/)
  let inbox = (await board('guest')).inbox
  assert.equal(inbox[0].pilot, host.pilot)
  assert.deepEqual(Object.keys(inbox[0]).sort(), ['invitation', 'name', 'pilot'])
  const accept = { action: 'accept', invitation: inbox[0].invitation }
  await assert.rejects(social('outsider', accept), /已失效/)
  await social('guest', { ...accept, action: 'decline' })
  await assert.rejects(social('guest', accept), /已失效/)
  await send()
  inbox = (await board('guest')).inbox
  await social('guest', { action: 'accept', invitation: inbox[0].invitation })
  assert.equal((await board('guest')).inbox.length, 0)
  await assert.rejects(send(), /已有师傅/)
  assert.equal((await board('host')).pupils[0].pilot, guest.pilot)
})
scenario('并发抢名额、互拜和双师竞争始终保持单师与五徒', async ({ open, board, code, join }) => {
  const a = await open('A'),
    b = await open('B')
  a.code = await code('A')
  b.code = await code('B')
  const race = await Promise.allSettled([join('A', b), join('B', a)])
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1)
  const master = await open('master')
  master.code = await code('master')
  const requests = await Promise.all(Array.from({ length: 8 }, (_, i) => open('child' + i, master.code)))
  assert.equal(requests.filter((r) => r.mentors?.master).length, 5)
  assert.equal(requests.filter((r) => r.mentorNotice === '徒弟已满').length, 3)
  assert.deepEqual(
    (await board('master')).pupils.map((m) => m.slot),
    [0, 1, 2, 3, 4],
  )
  await open('c')
  const two = await Promise.allSettled([join('c', a), join('c', b)])
  assert.equal(two.filter((r) => r.status === 'fulfilled').length, 1)
})
scenario(
  '实跑到账才按 5% 累计，重复结算、并发领取、跨代和解绑不多发，旧收益可领',
  async ({ db, open, code, social, board }) => {
    await open('grand')
    const teacher = await open('teacher', await code('grand'))
    const student = await open('student', await code('teacher'))
    const col = db.collection('minigame_players')
    async function begin(version) {
      await col.updateOne(
        { _id: 'student' },
        { $set: { 'profile.kit': { stock: { boost: 1 }, packed: ['boost'] } } },
      )
      const { ticket } = await play(db, 'student', { op: 'start', version, track: 0, rules: 'kit' }, 1000)
      await col.updateOne({ _id: 'student' }, { $set: { 'flight.seed': 2 } })
      const segment = { id: ticket.id, from: 0, ticks: 1253, edges, actions: [], mode: 'extract' }
      return () => play(db, 'student', { op: 'segment', segment, mentorReward: 999999 }, 30000)
    }
    const first = await begin(0)
    assert.equal((await board('teacher')).pending, 0)
    const results = await Promise.all([first(), first()])
    assert.equal(results[0].receipt.units, 2784)
    assert.equal(results[0].profile.units, 2784)
    assert.deepEqual(results[0], results[1])
    await first()
    assert.equal((await board('teacher')).pending, 139)
    assert.equal((await board('teacher')).pupils[0].earned, 139)
    await play(
      db,
      'student',
      { op: 'change', version: 2, change: { kind: 'vault', command: { action: 'sell', id: 'compass' } } },
      31000,
    )
    assert.equal((await board('teacher')).pending, 139)
    const second = await begin(3)
    await second()
    assert.equal((await board('teacher')).pending, 278)
    const third = await begin(5)
    await social('teacher', { action: 'leave', link: student.mentors.master.link }, 1000 + 30 * 86400000)
    await third()
    const after = await board('teacher')
    assert.equal(after.pupils.length, 0)
    assert.equal(after.pending, 278)
    const take = () => social('teacher', { action: 'claim', version: teacher.version, amount: 9999999 })
    const claims = await Promise.allSettled([take(), take()])
    assert.equal(claims.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal((await open('teacher')).profile.units, 278)
    assert.equal((await board('teacher')).pending, 0)
    assert.equal((await board('grand')).total, 0)
    const p = { mentor: { pilot: 't', link: 'l', slot: 0 } }
    contribute(p, 'l', 100000000, 5)
    assert.equal(p.mentorCredits[0].points / 100, 5000000)
  },
)
scenario('上线分界保留旧展柜与存量余额，后台调参后按新比例发放，仅调整一次', async ({ db, open }) => {
  const day = 86400000,
    now = Date.now()
  await open('old')
  await db.collection('minigame_players').updateOne(
    { _id: 'old' },
    {
      $set: {
        'profile.vault.shelf': ['leaf'],
        'profile.vault.at': now - day,
        'profile.vault.stock.leaf': 1,
        'profile.units': 32100,
      },
    },
  )
  await Promise.all([ensureIncomeRevision(db), ensureIncomeRevision(db)])
  const config = await latest(db)
  assert.equal(config.revision, 1)
  assert.equal(config.values.incomePct, 40)
  const claim = await play(
    db,
    'old',
    { op: 'change', version: 0, balanceRevision: 1, change: { kind: 'vault', command: { action: 'claim' } } },
    config.publishedAt + day,
  )
  assert.equal(claim.profile.units, 32100 + 600 + 240)
  const next = await publish(db, { expected: 1, values: { incomePct: 60, mentorPct: 7 }, note: '调参' })
  withBalance(next, () => {
    assert.equal(payout(100, 50, 0, flightLoadout(fresh(), [], [])), 1200)
    assert.equal(chestBonus(0), 0.6)
  })
  await ensureIncomeRevision(db)
  assert.equal((await latest(db)).revision, 2)
})
