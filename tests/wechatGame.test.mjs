import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../scripts/load-server-modules.mjs'
import { withDatabase } from './helpers/mongo.mjs'
import { edges } from '../minigame/test/route.mjs'

const mongo = 'data:text/javascript,' + encodeURIComponent(`
  let db
  export const useDb = value => { db = value }
  export const getDb = async () => db
  export const mongoEnabled = () => true
`)
const hooks = loadServerModules(new Map([['@server/db/mongo', mongo]]))
const { useDb } = await import(mongo)
const { miniPlayers } = await import('../server/admin/miniPlayers.ts')
const { gameLogs } = await import('../server/admin/gameLogs.ts')
const { writeMiniLog, backfillWechatLogs } = await import('../server/minigame/runLog.ts')
const { authorize, login } = await import('../server/minigame/login.ts')
const { openGame, play } = await import('../server/minigame/store.ts')
const { advance, newRun, startPower, HZ } = await import('../src/lib/jetRun.ts')
const { pilotName } = await import('../src/lib/miniPort.ts')
const { SEGMENT_TICKS } = await import('../src/lib/miniGame.ts')
const {publish,history,ensureIncomeRevision,ensureRetunedDefaults}=await import('../server/minigame/balance.ts')
const {withBalance,baseline}=await import('../src/lib/miniBalance.ts')
const {preparedRun,payout}=await import('../src/lib/miniGame.ts')
const { applyAction } = await import('../src/lib/jetSkills.ts')
const { exitCenter } = await import('../src/lib/jetLoot.ts')
hooks.deregister()

// The extraction case uses the same kit and recorded inputs as the packaged client.
// The checkpoint case also exercises the older single-starter protocol.
async function launch(db, account, seed, options) {
  await openGame(db, account)
  await db.collection('minigame_players').updateOne({ _id: account }, { $set: { 'profile.kit': {stock:{boost:1},packed:['boost']} } })
  const { ticket } = await play(db, account, { op: 'start', version: 0, track: 0, ...options }, 0)
  assert.ok(ticket.id && ticket.seed > 0)
  await db.collection('minigame_players').updateOne({ _id: account }, { $set: { 'flight.seed': seed } })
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
  useDb(db)
  const id = await launch(db, 'one', 2, { rules: 'kit' })
  const started = (await gameLogs({source:'wechat',status:'pending'},new Date(100))).rows[0]
  assert.equal(started.id,id)
  assert.equal(started.state,'launched')
  const segment = { id, from: 0, ticks: 1253, edges, actions: [], mode: 'extract' }
  const finishAt = Math.ceil(segment.ticks * 1000 / HZ)
  const submit = (overrides = {}, now = finishAt) => play(db, 'one', {
    op: 'segment', segment: { ...segment, ...overrides }, units: 9999999, meters: 1000000,
  }, now)
  await assert.rejects(submit({}, 100), { status: 400 })
  for (const bad of [{ ticks: segment.ticks - 1 }, { mode: 'crash' }, { edges: [0, 0] }, { actions: [[5, 'skill']] }])
    await assert.rejects(submit(bad), { status: 400 })
  await assert.rejects(submit({ from: 1 }), { status: 409 })
  const [a, b] = await Promise.all([submit(), submit()])
  assert.deepEqual(a, b)
  assert.deepEqual(await submit(), a)
  assert.equal(a.version, 2)
  assert.equal(a.profile.flights, 1)
  assert.equal(a.profile.units, 2784)
  assert.deepEqual(a.profile.vault.stock, { compass: 2, bell: 1, anchor: 1, sprig: 1 })
  assert.deepEqual(a.receipt, { units: 2784, bonus: 0, record: true, extracted: true })
  await assert.rejects(submit({ mode: 'crash' }), { status: 409 })
  const logs = await gameLogs({source:'wechat', q:'#'+a.pilot.toLowerCase()},new Date(finishAt))
  assert.deepEqual([logs.total,logs.players,logs.best,logs.paid],[1,1,294,0.2784])
  const finished=logs.rows[0]
  assert.equal(finished.userId,'wx:'+a.pilot)
  assert.equal(finished.source,'wechat')
  assert.equal(finished.name,'#'+a.pilot)
  assert.equal(finished.ticks,segment.ticks)
  assert.equal(finished.coins,192)
  assert.equal(finished.state,'exit')
  assert.equal(finished.cargo.extracted,true)
  assert.equal(finished.cargo.items.length,5)
  assert.equal(finished.share,undefined)
  assert.doesNotMatch(JSON.stringify(logs),/digest|snapshot|seed|token|edges|account/)
  assert.equal((await gameLogs({source:'web'},new Date(finishAt))).total,0)
  const other = await openGame(db, 'two')
  const board = await play(db, 'two', { op: 'leaderboard', track: 0 })
  assert.deepEqual(board.leaders, [{ pilot: a.pilot, name: pilotName(a.pilot), stations: [], meters: 294, look: { head:'polar',body:'polar',back:'polar',scene:'polar' }, ride:'pulse' }])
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
  await assert.rejects(change(3, buy), { status: 400 })
  const equipped = await change(3, { kind: 'open', count: 1 })
  assert.equal(equipped.profile.units, 3504)
  assert.equal(equipped.profile.album.keys.length, 1)
  assert.equal(equipped.profile.vault.stock.compass, 1)
  await change(4, { kind: 'vault', command: { action: 'display', id: 'bell' } })
  const claim = { kind: 'vault', command: { action: 'claim', now: 1e12 } }
  await assert.rejects(change(5, claim), { status: 400 })
  // One day of the displayed bell: 0.126 at the 40% payout ratio.
  assert.equal((await change(5, claim, 30000 + 86400000)).profile.units, 3504 + 504)
}))

test('Checkpoint replay resumes across Mongo roundtrip and pays only on a real crash', () => withDatabase(async db => {
  useDb(db)
  const seed = 8
  const id = await launch(db, 'long', seed, { starter: 'rush' })
  const s = newRun(seed)
  startPower(s, 'rush')
  const trace = []
  while (!s.ended && s.tick < SEGMENT_TICKS * 2) {
    // Release after the checkpoint to force a real crash in the second segment.
    const held = s.tick < SEGMENT_TICKS && s.y + s.vy * 0.185 > s.gates[s.next].y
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
  const pending=await gameLogs({source:'wechat',status:'pending'},new Date(50000))
  assert.equal(pending.total,1)
  assert.equal(pending.paid,0)
  assert.equal(pending.rows[0].state,'checkpoint')
  const older=await db.collection('minigame_players').findOne({_id:'long'})
  assert.equal((await send(0, SEGMENT_TICKS, 'save')).version, saved.version)
  const done = await send(SEGMENT_TICKS, s.tick, 'crash')
  assert.equal(done.profile.best[0], s.meters)
  assert.equal(done.receipt.extracted, false)
  assert.deepEqual(done.profile.vault.stock, {})
  assert.equal(done.profile.flights, 1)
  await writeMiniLog(db,older)
  const audit=await gameLogs({source:'wechat'},new Date(100000))
  assert.equal(audit.total,1)
  assert.equal(audit.rows[0].state,'crash')
  assert.equal(audit.rows[0].meters,s.meters)
  assert.equal(audit.paid,done.profile.units/10000)
  await play(db, 'long', { op:'start',rules:'kit',track:0,version:done.version })
  await assert.rejects(send(SEGMENT_TICKS, s.tick, 'crash'), { status: 409 })
}))

test('微信旧档只补真实最近一局，限定时间，保留主站数据，编号和账户隔离', () => withDatabase(async db => {
  useDb(db)
  const now = new Date()
  const old = +now - 1000
  const players = db.collection('minigame_players')
  const legacy = { _id:'private-identity', version:2, pilot:'76B7ABCDEF',
    profile: {best:[37,0,0,0],flights:1,units:368},
    flight:{id:'legacy',began:old-5000,touched:old,seed:111,track:0,
      receipt:{units:368,bonus:0,record:true,extracted:false}} }
  await players.insertMany([
    legacy,
    {...legacy,_id:'another',pilot:'AB12345678',profile:{best:[124,0,0,0],flights:5,units:20368},
      flight:{...legacy.flight,id:'older',receipt:{units:368,bonus:2,record:false,extracted:true}}},
    {...legacy,_id:'long-ago',pilot:'DEF0123456',flight:{...legacy.flight,id:'expired',began:old-91*86400000,touched:old-91*86400000}},
  ])
  await db.collection('game_run_logs').insertOne({_id:'main-run',userId:'main',startedAt:now,track:1,result:{state:'exit',sparks:1.2,meters:381}})
  await backfillWechatLogs(db,now)
  await backfillWechatLogs(db,now)
  const all=await gameLogs({},now)
  assert.deepEqual([all.total,all.players,all.paid,all.best],[3,3,3.2736,381])
  const site=await gameLogs({source:'web'},now)
  assert.equal(site.total,1)
  assert.equal(site.rows[0].source,'web')
  const wx=await gameLogs({source:'wechat',q:'wx:76b7abcdef'},now)
  assert.equal(wx.total,1)
  assert.equal(wx.paid,0.0368)
  assert.equal(wx.rows[0].meters,37)
  assert.equal(wx.rows[0].partial,true)
  assert.equal(wx.rows[0].coins,undefined)
  assert.equal(wx.rows[0].ticks,undefined)
  assert.equal((await gameLogs({source:'wechat',status:'miss'},now)).total,0)
  const win = await gameLogs({source:'wechat',status:'won',userId:'wx:AB12345678'},now)
  assert.equal(win.total,1)
  assert.equal(win.paid,2.0368)
  assert.equal(win.rows[0].meters,undefined)
  assert.equal(await db.collection('game_run_logs').countDocuments({}),3)
  const page = await miniPlayers({period:'24h',limit:1,sort:'flights'},now)
  assert.equal(page.total,2)
  assert.equal(page.wechat[0].flights,5)
  assert.equal(page.wechat[0].sparks,2.0368)
  const second = await miniPlayers({period:'24h',limit:1,page:2,sort:'flights'},now)
  assert.equal(second.wechat[0].pilot,'76B7ABCDEF')
  assert.equal(second.wechat[0].createdAt,null)
  assert.equal(second.wechat[0].lastActiveAt,new Date(old).toISOString())
  assert.equal((await miniPlayers({q:'#76b7'},now)).total,1)
  assert.equal((await miniPlayers({q:'.*'},now)).total,0)
  assert.doesNotMatch(JSON.stringify([all,page,second]),/private-identity|seed|digest|token|session|_id/)
  const fresh=await openGame(db,'login-only',+now)
  const latest=await miniPlayers({sort:'active'},now)
  assert.equal(latest.wechat[0].pilot,fresh.pilot)
  assert.equal(latest.wechat[0].createdAt,now.toISOString())
  assert.equal(latest.wechat[0].flights,0)
  assert.equal((await gameLogs({},now)).total,3)
  assert.equal(await db.collection('users').countDocuments({}),0)
}))

test('运营调参有版本保护，启动后改价不影响回放、单局收入与库存',()=>withDatabase(async db=>{
 const id='balance-test'
 const values={initial:10,coin:0.004,meter:0.002,reward0:2,pace0:120,tool_radar:0.5}
 const write=()=>publish(db,{expected:0,values,note:'调高首图收益'},100)
 const race=await Promise.allSettled([write(),write()])
 assert.equal(race.filter(r=>r.status==='fulfilled').length,1)
 assert.equal(race.find(r=>r.status==='rejected').reason.status,409)
 const first=await openGame(db,id,200)
 assert.equal(first.balance.revision,1)
 assert.equal(first.profile.units,100000)
 const buy={op:'change',change:{kind:'supply',action:'buy',id:'radar'},version:0}
 await assert.rejects(play(db,id,buy,210),{status:412})
 const reply=await play(db,id,{...buy,balanceRevision:1,values:{tool_radar:0}},220)
 assert.equal(reply.profile.units,95000)
 const start=await play(db,id,{op:'start',rules:'kit',track:0,version:1,balanceRevision:1,launch:'trial'},300)
 const {ticket,balance}=start
 const run=withBalance(balance,()=>{
  const s=preparedRun(ticket.seed,0,ticket.loadout)
  while(!s.ended&&s.tick<2700)advance(s,false)
  return s
 })
 assert.ok(run.ended)
 const earned=withBalance(balance,()=>payout(run.meters,run.coins,0,ticket.loadout))
 assert.ok(earned>0)
 await publish(db,{expected:1,values:{coin:0,meter:0,pace0:250,tool_radar:2},note:'降低收益'},400)
 const restored=await play(db,id,{op:'profile',launch:'trial'},405)
 assert.equal(restored.balance.revision,1)
 const request={op:'segment',segment:{id:ticket.id,from:0,ticks:run.tick,edges:[],actions:[],mode:'crash'}}
 const result=await play(db,id,request,90000)
 assert.equal(result.balance.revision,2)
 assert.equal(result.receipt.units,earned)
 assert.deepEqual((await play(db,id,request,90001)).receipt,result.receipt)
 await assert.rejects(play(db,id,{...buy,version:result.version,balanceRevision:1},90002),{status:412})
 const returned=await openGame(db,id,90003)
 assert.equal(returned.profile.units,result.profile.units)
 assert.equal(returned.profile.kit.stock.radar,0)
 assert.deepEqual((await history(db)).map(r=>r.revision),[2,1,0])
 await publish(db,{expected:2,values:{},note:'恢复初始'},90004)
 assert.equal((await openGame(db,id)).balance.revision,3)
}))
test('展柜按新旧日收益分段累计，降低携带上限不吞库存，调高里程不收回卡包',()=>withDatabase(async db=>{
 const day=86400000
 const id='vault-test'
 // Pin the original grant schedule so the migration actually raises the threshold.
 await publish(db,{expected:0,values:{welcome:1,pack:200},note:'旧里程档'},0)
 await openGame(db,id,0)
 await db.collection('minigame_players').updateOne({_id:id},{$set:{
  'profile.vault.shelf':['leaf'],'profile.vault.stock.leaf':1,'profile.album.meters':800,
  'profile.kit':{stock:{boost:1,armor:1},packed:['boost','armor']},
 }})
 await publish(db,{expected:1,values:{daily_leaf:0.04,capacity:1,pack:500},note:'第一档'},day)
 await publish(db,{expected:2,values:{daily_leaf:0.08,capacity:1,pack:500},note:'第二档'},day*2)
 const claimed=await play(db,id,{op:'change',balanceRevision:3,version:0,change:{kind:'vault',command:{action:'claim'}}},day*3)
 // A day each at the default 0.06, then 0.04 and 0.08, after the 40% payout ratio.
 assert.equal(claimed.profile.units,240+160+320)
 assert.equal(claimed.profile.album.guaranteed,5)
 assert.deepEqual(claimed.profile.kit.packed,['boost'])
 assert.equal(claimed.profile.kit.stock.armor,1)
 await assert.rejects(publish(db,{expected:3,values:{oddsR:1},note:'错误概率'}),{status:400})
 await assert.rejects(publish(db,{expected:3,values:{coin:-1},note:'负数'}),{status:400})
}))

test('1.9 默认值只发布一次：仍是旧默认的线上参数跟随，后台调过的保留，展柜按发布时间分段计息', async () => {
  await withDatabase(async db => {
    useDb(db)
    const day = 86400000
    // A live revision from 1.8.8 defaults, with one yield and one duration tuned in the console.
    const legacy = { ...baseline, daily_leaf: 0.02, pass10: 0.32, manual_magnet: 6, skill_ray: 228, daily_rose: 0.7, manual_rush: 3.5 }
    await db.collection('minigame_balance').insertOne({ _id: 1, revision: 1, values: legacy, incomeMigration: true, changes: 1, note: '1.8.0', publishedAt: 0 })
    await openGame(db, 'shelf', 0)
    await db.collection('minigame_players').updateOne({ _id: 'shelf' }, { $set: { 'profile.vault.shelf': ['leaf'], 'profile.vault.stock.leaf': 1 } })
    await Promise.all([ensureRetunedDefaults(db, day), ensureRetunedDefaults(db, day)])
    await ensureRetunedDefaults(db, day * 2)
    const rows = await history(db)
    assert.deepEqual(rows.map(r => r.revision), [2, 1, 0])
    const live = rows[0]
    assert.equal(live.publishedAt, day)
    assert.equal(live.changes, 4)
    assert.deepEqual([live.values.daily_leaf, live.values.pass10, live.values.manual_magnet, live.values.skill_ray], [0.06, 0.96, 9, 330])
    assert.deepEqual([live.values.daily_rose, live.values.manual_rush], [0.7, 3.5])
    // One day at the old yield before the publication, one at the new yield after it.
    const claim = { op: 'change', balanceRevision: 2, version: 0, change: { kind: 'vault', command: { action: 'claim' } } }
    assert.equal((await play(db, 'shelf', claim, day * 2)).profile.units, 80 + 240)
    // Setting an old value again in the console is not undone on the next start.
    await publish(db, { expected: 2, values: { ...live.values, daily_leaf: 0.02 }, note: '恢复风向羽' }, day * 3)
    await ensureRetunedDefaults(db, day * 4)
    assert.deepEqual((await history(db)).map(r => [r.revision, r.values.daily_leaf]), [[3, 0.02], [2, 0.06], [1, 0.02], [0, undefined]])
  })
  // A database that starts on 1.9 already has the new values and gets no extra revision.
  await withDatabase(async db => {
    await ensureIncomeRevision(db)
    await ensureRetunedDefaults(db)
    assert.deepEqual((await history(db)).map(r => r.revision), [1, 0])
    assert.equal((await history(db))[0].values.daily_leaf, 0.06)
  })
})

test('1.9 新规则：服务端回放卡牌选择，撤离带回头盔和背包，坠毁遗失', () => withDatabase(async db => {
  useDb(db)
  const id = 'rogue-pilot'
  const players = db.collection('minigame_players')
  await openGame(db, id)
  await players.updateOne({ _id: id }, { $set: { 'profile.kit': { stock: { helm2: 1, pack3: 1, boost: 1 }, packed: ['helm2', 'pack3', 'boost'] } } })
  const start = async (version, now) => {
    const { ticket } = await play(db, id, { op: 'start', version, track: 0, rules: 'rogue', assist: 'hover' }, now)
    await players.updateOne({ _id: id }, { $set: { 'flight.seed': 2 } })
    return ticket
  }
  const ticket = await start(0, 0)
  assert.equal(ticket.loadout.rogue, true)
  assert.deepEqual(ticket.loadout.kit, ['helm2', 'pack3', 'boost'])
  // Fly the client's simulation to the first exit, choosing the second card at every offer.
  const fly = (loadout, steer, stop) => {
    const s = preparedRun(2, 0, loadout)
    const edges = [], actions = []
    let held = false
    while (!s.ended && s.tick < 2600 && !stop(s)) {
      if (s.offer) {
        const pick = [s.tick, 'pick', 1, s.offer[1]]
        assert.ok(applyAction(s, pick))
        actions.push(pick)
      }
      const down = steer(s)
      if (down !== held) {
        edges.push(s.tick)
        held = down
      }
      advance(s, held)
    }
    return { s, edges, actions }
  }
  const aim = (s) => {
    const h = s.hunt
    const target = h.exitY && s.meters >= h.exit - 14 && s.meters <= h.exit + 5 ? exitCenter(h, s.tick) : s.gates[s.next].y
    return s.y + s.vy * 0.185 > target
  }
  const out = fly(ticket.loadout, aim, (s) => s.tick > 0 && s.hunt.entered === s.tick)
  assert.ok(out.actions.length >= 1)
  assert.equal(out.s.hunt.entered, out.s.tick)
  const segment = { id: ticket.id, from: 0, ticks: out.s.tick, edges: out.edges, actions: out.actions, mode: 'extract' }
  const done = await play(db, id, { op: 'segment', segment }, Math.ceil((out.s.tick * 1000) / HZ))
  assert.equal(done.receipt.extracted, true)
  assert.deepEqual(done.profile.kit.stock, { helm2: 1, pack3: 1, boost: 0 })
  assert.deepEqual(done.profile.kit.packed, ['helm2', 'pack3'])
  assert.deepEqual(Object.keys(done.profile.vault.stock).length, out.s.hunt.bag.length > 0 ? new Set(out.s.hunt.bag).size : 0)
  // A crash keeps the payout of the distance but loses the worn gear.
  const second = await start(done.version, 100000)
  assert.deepEqual(second.loadout.kit, ['helm2', 'pack3'])
  const crash = fly(second.loadout, () => false, () => false)
  assert.ok(crash.s.ended)
  const lost = await play(db, id, { op: 'segment', segment: { id: second.id, from: 0, ticks: crash.s.tick, edges: crash.edges, actions: crash.actions, mode: 'crash' } }, 100000 + Math.ceil((crash.s.tick * 1000) / HZ))
  assert.equal(lost.receipt.extracted, false)
  assert.deepEqual(lost.profile.kit.stock, { helm2: 0, pack3: 0, boost: 0 })
  assert.deepEqual(lost.profile.kit.packed, [])
}))

test('火花卡包按服务端定价，并发购买和开包只扣一次，免费包次数独立', () => withDatabase(async db => {
  const id = 'pack-buyer'
  await publish(db, { expected: 0, values: { initial: 7, pack_stardust: 6 }, note: '星尘包测试' })
  await openGame(db, id)
  const change = (version, change) => play(db, id, { op: 'change', version, balanceRevision: 1, change })
  const once = async (version, command) => {
    const results = await Promise.allSettled([change(version, command), change(version, command)])
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
    assert.equal(results.find(r => r.status === 'rejected').reason.status, 409)
    return (await openGame(db, id)).profile
  }
  const buy = { kind: 'pack', id: 'stardust', price: 0 }
  const open = { kind: 'open', pack: 'stardust', count: 1 }
  await assert.rejects(change(0, open), { status: 400 })
  const bought = await once(0, buy)
  assert.equal(bought.units, 10000)
  assert.equal(bought.album.packStock.stardust, 1)
  await assert.rejects(change(1, buy), { status: 400 })
  const opened = await once(1, open)
  assert.equal(opened.units, 10000)
  assert.equal(opened.album.packStock.stardust, 0)
  assert.equal(opened.album.keys.length, 1)
  await assert.rejects(change(2, open), { status: 400 })
  const free = { kind: 'open', count: 1 }
  await change(2, free)
  assert.equal((await change(3, free)).profile.album.keys.length, 3)
  await assert.rejects(change(4, free), { status: 400 })
}))
