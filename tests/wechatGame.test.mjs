import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../scripts/load-server-modules.mjs'
import { withDatabase } from './helpers/mongo.mjs'

const hooks = loadServerModules()
const { authorize, login } = await import('../server/minigame/login.ts')
const { openGame, play } = await import('../server/minigame/store.ts')
const { advance, newRun, startPower } = await import('../src/lib/jetRun.ts')
const { SEGMENT_TICKS } = await import('../src/lib/miniGame.ts')
hooks.deregister()

// Real inputs reaching the second exit on course seed 2.
const edges = [
  0, 5, 7, 8, 10, 11, 13, 14, 16, 17, 19, 20, 21, 22, 23, 24, 26, 27, 28, 29, 31, 32, 33, 34, 35, 36, 37, 38,
  40, 41, 42, 43, 44, 45, 47, 48, 49, 50, 51, 52, 54, 55, 56, 57, 58, 59, 61, 62, 63, 64, 65, 66, 68, 69, 70,
  71, 72, 73, 75, 76, 77, 78, 79, 80, 81, 82, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 113, 114, 171,
  172, 240, 241, 303, 304, 323, 324, 343, 344, 363, 364, 427, 428, 485, 486, 564, 565, 622, 623, 685, 686,
  724, 725, 769, 770, 832, 833, 873, 874, 959, 960, 989, 990, 1053, 1054, 1101, 1102,
]

const start = { op: 'start', version: 0, track: 0, starter: 'rush' }
async function launch(db, account) {
  await openGame(db, account)
  const { ticket } = await play(db, account, start, 0)
  assert.ok(ticket.id && ticket.seed > 0)
  await db.collection('minigame_players').updateOne({ _id: account }, { $set: { 'flight.seed': 2 } })
  return ticket.id
}

test('WeChat identity and sessions remain separate from public data', () => withDatabase(async db => {
  const openid = 'private-wechat-id'
  const exchange = async () => openid
  await assert.rejects(login(db, '', exchange), { status: 400 })
  const a = await login(db, 'abcdef', exchange)
  const b = await login(db, 'fedcba', exchange)
  assert.notEqual(a.token, b.token)
  assert.equal(a.account, b.account)
  assert.equal(await authorize(db, a.token), a.account)
  await assert.rejects(authorize(db, null), { status: 401 })
  await assert.rejects(authorize(db, a.account), { status: 401 })
  const game = await openGame(db, a.account)
  const sessions = db.collection('minigame_sessions')
  const stored = JSON.stringify(await sessions.find().toArray())
  assert.ok(!stored.includes(a.token) && !stored.includes(openid))
  assert.ok(!JSON.stringify(game).includes(a.account))
  assert.equal(game.pilot, (await openGame(db, b.account)).pilot)
  await sessions.updateMany({}, { $set: { expiresAt: new Date(0) } })
  await assert.rejects(authorize(db, a.token), { status: 401 })
}))

test('Server rejects invalid flights and settles concurrent exit requests only once', () => withDatabase(async db => {
  const id = await launch(db, 'one')
  const segment = { id, from: 0, ticks: 1120, edges, actions: [], mode: 'extract' }
  const submit = (overrides = {}, now = 20000) => play(db, 'one', {
    op: 'segment', segment: { ...segment, ...overrides }, units: 9999999, meters: 1000000,
  }, now)
  await assert.rejects(submit({}, 100), { status: 400 })
  for (const bad of [{ ticks: 1119 }, { mode: 'crash' }, { edges: [0, 0] }, { actions: [[5, 'skill']] }])
    await assert.rejects(submit(bad), { status: 400 })
  await assert.rejects(submit({ from: 1 }), { status: 409 })
  const [a, b] = await Promise.all([submit(), submit()])
  assert.deepEqual(a, b)
  assert.deepEqual(await submit(), a)
  assert.equal(a.version, 2)
  assert.equal(a.profile.flights, 1)
  assert.equal(a.profile.units, 8904)
  assert.deepEqual(a.profile.vault.stock, { compass: 3, bell: 1, cog: 1 })
  assert.deepEqual(a.receipt, { units: 8904, bonus: 0, record: true, extracted: true })
  await assert.rejects(submit({ mode: 'crash' }), { status: 409 })
  const other = await openGame(db, 'two')
  const board = await play(db, 'two', { op: 'leaderboard', track: 0 })
  assert.deepEqual(board.leaders, [{ pilot: a.pilot, meters: 294 }])
  assert.deepEqual(board.profile, other.profile)
  assert.deepEqual((await play(db, 'two', { op: 'leaderboard', track: 1 })).leaders, [])
  await assert.rejects(play(db, 'two', { op: 'segment', segment }), { status: 409 })

  const change = (version, change, now = 30000) => play(db, 'one', { op: 'change', version, change }, now)
  const sell = { kind: 'vault', command: { action: 'sell', id: 'compass' } }
  const buy = { kind: 'outfit', index: 1, price: 0 }
  await assert.rejects(change(2, buy), { status: 400 })
  await assert.rejects(change(2, { kind: 'vault' }), { status: 400 })
  const results = await Promise.allSettled([change(2, sell), change(2, sell)])
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
  assert.equal(results.find(r => r.status === 'rejected').reason.status, 409)
  const equipped = await change(3, buy)
  assert.equal(equipped.profile.units, 704)
  assert.equal(equipped.profile.equipped, 1)
  assert.equal(equipped.profile.vault.stock.compass, 2)
  await change(4, { kind: 'vault', command: { action: 'display', id: 'bell' } })
  const claim = { kind: 'vault', command: { action: 'claim', now: 1e12 } }
  await assert.rejects(change(5, claim), { status: 400 })
  assert.equal((await change(5, claim, 30000 + 86400000)).profile.units, 1204)
}))

test('Checkpoint replay resumes across Mongo roundtrip and pays only on a real crash', () => withDatabase(async db => {
  const id = await launch(db, 'long')
  const s = newRun(2)
  startPower(s, 'rush')
  const trace = []
  while (!s.ended && s.tick < SEGMENT_TICKS * 2) {
    const held = s.y + s.vy * 0.185 > s.gates[s.next].y
    if (s.pressed !== held) trace.push(s.tick)
    advance(s, held)
  }
  assert.ok(s.ended && s.tick > SEGMENT_TICKS)
  const send = (from, ticks, mode) => play(db, 'long', { op: 'segment', segment: {
    id, from, ticks, edges: trace.filter(t => t >= from && t < ticks), actions: [], mode,
  } }, ticks * 17)
  await assert.rejects(send(0, SEGMENT_TICKS - 1, 'save'), { status: 400 })
  await assert.rejects(send(0, s.tick, 'crash'), { status: 400 })
  const saved = await send(0, SEGMENT_TICKS, 'save')
  assert.equal(saved.profile.units, 0)
  assert.equal((await send(0, SEGMENT_TICKS, 'save')).version, saved.version)
  const done = await send(SEGMENT_TICKS, s.tick, 'crash')
  assert.equal(done.profile.best[0], s.meters)
  assert.equal(done.receipt.extracted, false)
  assert.deepEqual(done.profile.vault.stock, {})
  assert.equal(done.profile.flights, 1)
  await play(db, 'long', { ...start, version: done.version })
  await assert.rejects(send(SEGMENT_TICKS, s.tick, 'crash'), { status: 409 })
}))
