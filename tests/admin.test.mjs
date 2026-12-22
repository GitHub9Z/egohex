import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../scripts/load-server-modules.mjs'
import { withDatabase } from './helpers/mongo.mjs'

const mongo = 'data:text/javascript,' + encodeURIComponent(`
  let db
  export const useDb = value => { db = value }
  export const getDb = async () => db
  export const mongoEnabled = () => true
  export const pingMongo = async () => true
`)
const hooks = loadServerModules(new Map([
  ['@server/db/mongo', mongo],
  ['@server/social/posts', 'data:text/javascript,export const createPost = async () => ({ id: "published" })'],
  ['@server/news/linkImage', 'data:text/javascript,export const attachLinkImages = async links => links'],
]))
const { useDb } = await import(mongo)
const { adminDaily } = await import('../server/admin/overview.ts')
const { gameLogs } = await import('../server/admin/gameLogs.ts')
const { petMetrics } = await import('../server/admin/pets.ts')
const { recentActive } = await import('../server/admin/activity.ts')
const { listAdminUsers, getAdminUserDetail, adminUsersPage, listAdminEvents } = await import('../server/admin/inspect.ts')
const { setUserBadges } = await import('../server/admin/badges.ts')
const { chatJsonCompletion } = await import('../server/llm/chatJson.ts')
const { chatText } = await import('../server/llm/chatText.ts')
const { runNewsAgent } = await import('../server/llm/newsAgent.ts')
const { listLlmCallLogs, llmUsageSummary, logTime } = await import('../server/llm/logger.ts')
const { runTask } = await import('../server/automation/run.ts')
const { runAutomationTick } = await import('../server/automation/scheduler.ts')
const { listTasks, shanghaiDateKey } = await import('../server/automation/tasks.ts')
hooks.deregister()

test('运营趋势以北京时间零点分日，活跃去重，空日补零，排除已删内容与非私信', () =>
  withDatabase(async db => {
    const before = '2026-03-31T15:59:59.999Z'
    const after = '2026-03-31T16:00:00.000Z'
    const future = '2026-04-01T15:00:00.000Z'
    const now = new Date('2026-03-31T16:30:00.000Z')
    await db.collection('analytics_events').insertMany([
      { userId: 'a', createdAt: before }, { userId: 'b', createdAt: future },
      ...['a', 'a', 'c', null, ''].map(userId => ({ userId, createdAt: after })),
    ])
    await db.collection('users').insertMany([{ id: 'a', createdAt: before }, { id: 'c', createdAt: after }])
    await db.collection('posts').insertMany([{ createdAt: after }, { createdAt: after, deletedAt: after }])
    await db.collection('dm_messages').insertMany([{ kind: 'direct', createdAt: after }, { kind: 'group', createdAt: after }])
    const days = await adminDaily(db, now)
    assert.equal(days.length, 30)
    assert.deepEqual(days.slice(-3), [
      { date: '2026-03-30', activeUsers: 0, registrations: 0, posts: 0, dmMessages: 0 },
      { date: '2026-03-31', activeUsers: 1, registrations: 1, posts: 0, dmMessages: 0 },
      { date: '2026-04-01', activeUsers: 2, registrations: 1, posts: 1, dmMessages: 1 },
    ])
  }))

test('运营用户可按 ID、名片昵称、脱敏手机搜索，保存的身份标签同步至列表与详情', () =>
  withDatabase(async db => {
    useDb(db)
    const id = 'test-user-42'
    await db.collection('users').insertMany([
      { id, displayName: '旧名', phoneMasked: '180****9988' },
      { id: 'test-user-420', displayName: '无名片' },
    ])
    await db.collection('user_cards').insertOne({ userId: id, displayName: '新名字(A)' })
    const badges = await setUserBadges(id, [{ text: '联合创始人', color: '#ffe7ad', background: '#163e32' }])
    for (const term of [id, '新名字(', '180****9988']) {
      const rows = await listAdminUsers(term)
      assert.deepEqual(rows.map(row => row.id), [id])
      assert.equal(rows[0].displayName, '新名字(A)')
      assert.deepEqual(rows[0].badges, badges)
    }
    assert.deepEqual((await getAdminUserDetail(id)).badges, badges)
    await setUserBadges(id, [])
    assert.deepEqual((await listAdminUsers(id))[0].badges, [])
    await assert.rejects(setUserBadges('test-user-420', badges), { status: 404 })
  }))

test('模型日志可按状态与包含特殊字符的字面关键词筛选', () =>
  withDatabase(async db => {
    useDb(db)
    await db.collection('llm_call_logs').insertMany([
      { id: 'one', userPrompt: '搜索 [AI]', status: 'ok' },
      { id: 'two', userPrompt: '搜索 [AI]', status: 'error' },
      { id: 'three', userPrompt: 'AI', status: 'ok' },
    ])
    const rows = await listLlmCallLogs({ q: '[AI', status: 'ok' })
    assert.deepEqual(rows.map(r => r.id), ['one'])
  }))

test('按北京时间对账，结束时间排除，分页能穿过最近 100 条且汇总不受分页影响', () =>
  withDatabase(async db => {
    useDb(db)
    const query = { from:logTime('2026-12-22T14:00'),until:logTime('2026-12-22T15:00'),limit:10,page:11 }
    assert.equal(query.from,'2026-12-22T06:00:00.000Z')
    assert.equal(logTime('2026-02-30T14:00'), undefined)
    const rows = Array.from({length:105},(_,i)=>({
      id:String(i), createdAt:query.from, model:'deepseek-flash',
      ...(i<101 ? {meta:{totalTokens:100}} : {httpStatus:402}),
    }))
    await db.collection('llm_call_logs').insertMany([...rows,{id:'outside',createdAt:query.until}])
    assert.deepEqual((await listLlmCallLogs(query)).map(r=>r.id),['4','3','2','1','0'])
    assert.deepEqual(await llmUsageSummary(query),{count:105,withUsage:101,tokens:10100,insufficient:4})
  }))

function mockConfig(ctx) {
  const config = {
    DM_LLM_API_KEY: 'test-only-secret', DM_LLM_BASE_URL: 'https://api.deepseek.com/v1',
    DM_LLM_MODEL: 'deepseek-flash', NEWS_PROVIDER: 'deepseek',
  }
  const prior = { ...process.env }
  ctx.after(() => {
    for (const key of Object.keys(config)) {
      if (prior[key] === undefined) delete process.env[key]
      else process.env[key] = prior[key]
    }
  })
  Object.assign(process.env, config)
}

test('模型审计逐次记录用量，损坏响应、欠费和网络异常立即结束，隐藏密钥与事件正文', ctx =>
  withDatabase(async db => {
    useDb(db)
    mockConfig(ctx)
    const msg = content => ({choices:[{message:{content}}]})
    const responses = [
      {...msg('bad'),id:'out0',usage:{prompt_tokens:20,completion_tokens:3,prompt_cache_hit_tokens:10}},
      {...msg('{"ok":true}'),id:'out1',model:'resolved-model',usage:{total_tokens:17}},
      null, new Error('network failure'),
      {choices:[{message:{tool_calls:[{id:'call',type:'function',function:{name:'search_news',arguments:'{"query":"新能源"}'}}]}}]},
      {results:[{title:'测试',url:'https://example.org/a',rerank_score:3}]}, msg('正文'),
    ]
    let i = 0
    ctx.mock.method(globalThis,'fetch',async () => {
      const value = responses[i++]
      if (value instanceof Error) throw value
      return Response.json(value,{status:value===null ? 402 : 200, headers:{'x-request-id':'req-'+i}})
    })
    assert.equal(await chatJsonCompletion('extract','private-blog',{purpose:'event_extract'}),null)
    assert.equal(i,1)
    assert.deepEqual(await chatJsonCompletion('extract','second-blog',{purpose:'event_extract'}),{ok:true})
    assert.equal(await chatText('system','user'),null)
    assert.equal(await runNewsAgent({system:'s',user:'u'}),null)
    const article = await runNewsAgent({system:'s',user:'u',meta:{taskId:'task-abc'}})
    assert.equal(article.text,'正文')
    assert.equal(article.items.length,1)
    assert.equal(i,7)
    const rows=await listLlmCallLogs()
    assert.equal(rows.length,7)
    assert.doesNotMatch(JSON.stringify(rows),/test-only-secret|private-blog/)
    assert.deepEqual(await llmUsageSummary({}),{count:7,withUsage:2,tokens:40,insufficient:1})
    const [attempt] = await listLlmCallLogs({q:'req-1'})
    assert.equal(attempt.status,'error')
    assert.equal(attempt.meta.cachedTokens,10)
    const [success] = await listLlmCallLogs({q:'out1'})
    assert.equal(success.model,'resolved-model')
    assert.equal(success.meta.requestedModel,'deepseek-flash')
    assert.equal((await listLlmCallLogs({q:'task-abc'})).length,3)
    assert.equal((await listLlmCallLogs({purpose:'news_search'}))[0].model,'tool-search')
  }))

const searchCall = args => ({
  choices: [{ message: { tool_calls: [{
    id: 'c1', type: 'function', function: { name: 'search_news', arguments: args },
  }] } }],
})
const requestNews = searchCall('{"query":"医院"}')
const newsResult = { results: [{ title: '医院', url: 'https://example.org/a', rerank_score: 3 }] }

test('新闻搜索欠费、空结果、无效参数和重复工具调用均停止，不追加模型请求', ctx =>
  withDatabase(async db => {
    useDb(db)
    mockConfig(ctx)
    let queue, count
    ctx.mock.method(globalThis, 'fetch', async () => {
      count++
      const value = queue.shift()
      return Response.json(value ?? {}, { status: value == null ? 402 : 200 })
    })
    for (const responses of [
      [requestNews, null], [requestNews, { results: [] }], [searchCall('broken')],
      [requestNews, newsResult, requestNews],
    ]) {
      count = 0
      queue = [...responses]
      assert.equal(await runNewsAgent({ system: 's', user: 'u' }), null)
      assert.equal(count, responses.length)
    }
  }))

test('定时任务失败后轮询、强制调度、并发请求不重跑，保留手动执行和下个计划日', ctx =>
  withDatabase(async db => {
    useDb(db)
    mockConfig(ctx)
    const now = new Date('2026-12-23T15:59:00Z')
    ctx.mock.timers.enable({ apis: ['Date'], now })
    const runs = db.collection('automation_runs')
    await runs.createIndex({ taskId: 1, dateKey: 1 }, { unique: true })
    const task = {
      id: 'task', kind: 'user', userId: 'owner', enabled: true, frequency: 'daily', timeMinutes: 0,
      prompt: '行业新闻', visibility: 'public', createdAt: now.toISOString(), updatedAt: now.toISOString(),
    }
    await db.collection('automation_tasks').insertOne(task)
    let count = 0
    const queue = []
    ctx.mock.method(globalThis, 'fetch', async () => {
      count++
      const value = queue.shift()
      return Response.json(value ?? {}, { status: value == null ? 402 : 200 })
    })
    assert.equal((await runAutomationTick()).failed, 1)
    assert.equal((await runs.findOne({ dateKey: shanghaiDateKey() })).state, 'failed')
    assert.equal((await listTasks('owner'))[0].ranToday, false)
    assert.equal((await runAutomationTick()).skippedAlready, 1)
    assert.equal((await runAutomationTick({ force: true })).skippedAlready, 1)
    assert.equal((await runTask(task, { mode: 'publish' })).already, true)
    assert.equal(count, 1)
    ctx.mock.timers.tick(120000)
    assert.equal((await runAutomationTick()).failed, 1)
    assert.equal(await runs.countDocuments(), 2)
    assert.equal(count, 2)
    queue.push(requestNews, newsResult, { choices: [{ message: { content: '# 标题\n\n正文\nhttps://example.org/a' } }] })
    const manual = () => runTask(task, { mode: 'publish', manual: true })
    const results = await Promise.all([manual(), manual()])
    assert.equal(results.filter(r => r.ok).length, 1)
    assert.equal((await manual()).already, true)
    assert.equal((await runs.findOne({ dateKey: shanghaiDateKey() })).state, 'published')
    const [client] = await listTasks('owner')
    assert.equal(client.ranToday, true)
    assert.equal(client.lastError, undefined)
    assert.equal(count, 5)
  }))

test('全站活跃排序后再分页，今日与概览去重一致，排除游客、后台和无效账号', () =>
  withDatabase(async db => {
    useDb(db)
    const now = new Date('2026-04-02T16:12:00Z')
    const ago = minutes => new Date(+now - minutes * 60000).toISOString()
    const page = query => adminUsersPage({ sort: 'active', ...query }, now)
    const ids = p => p.users.map(u => u.id)
    await db.collection('users').insertMany(Array.from({ length: 65 }, (_, i) => ({
      id: 'id' + i, displayName: '用户' + i, createdAt: ago(i === 0 ? 50000 : 300 - i),
    })))
    await db.collection('user_cards').insertOne({ userId: 'id0', displayName: '更名', badges: [{ text: '顾问' }] })
    const rows = [['id1', 13], ['id0', 5], ['id0', 1], ['id2', 10], ['id4', 2200], ['missing', 1], [null, 1], ['', 1]]
    await db.collection('analytics_events').insertMany([
      ...rows.map(([userId, minutes]) => ({ userId, type: 'pageview', path: '/feed', createdAt: ago(minutes) })),
      { userId: 'id3', type: 'pageview', path: '/admin?view=users', createdAt: ago(0) },
    ])
    const first = await page({ limit: 2 })
    assert.deepEqual(ids(first), ['id0', 'id2'])
    assert.equal(first.total, 65)
    assert.equal(first.users[0].action.path, '/feed')
    assert.deepEqual(ids(await page({ page: 2, limit: 2 })), ['id1', 'id4'])
    assert.deepEqual(ids(await page({ period: 'today' })), ['id0', 'id2'])
    assert.deepEqual(ids(await page({ period: '24h' })), ['id0', 'id2', 'id1'])
    assert.equal((await page({ period: '7d' })).total, 4)
    assert.equal((await page({ period: 'never' })).total, 61)
    assert.equal((await page({ period: 'inactive' })).total, 0)
    assert.equal((await page({ badge: 'none' })).total, 64)
    assert.deepEqual(ids(await page({ q: '更名', badge: '顾问', period: 'today' })), ['id0'])
    assert.deepEqual(ids(await page({ sort: 'registered', limit: 1 })), ['id64'])
    assert.equal((await adminDaily(db, now)).at(-1).activeUsers, 2)
    const recent = await recentActive(db, now)
    assert.equal(recent.total, 3)
    assert.deepEqual(recent.users.map(u => u.displayName), ['更名', '用户2', '用户1'])
  }))

test('小喷友运营、用户筛选及明细忽略旧猫狗，混合账户余额按完整账本计算', () =>
  withDatabase(async db => {
    useDb(db)
    const createdAt = '2026-05-01T00:01:00Z'
    assert.equal((await petMetrics()).owners, 0)
    await db.collection('users').insertMany(['a','b','c'].map(id => ({ id, createdAt })))
    await db.collection('user_cards').insertOne({ userId: 'a', displayName: '小雨', badges: [{ text: '特约作者' }] })
    await db.collection('user_pets').insertMany([
      { userId: 'a', breed: 'corgi', updatedAt: createdAt, outfit: 'dino',
        adoptions: [{ breed: 'shiba', price: 0 }, { breed: 'corgi', price: 2, createdAt }],
        wardrobe: [{ id: 'dino', price: 1, createdAt }, { id: 'cap', price: 0 }] },
      { userId: 'b', breed: 'shiba', updatedAt: createdAt, outfit: 'dino' },
      { userId: 'missing', breed: 'shiba', wardrobe: [{ id: 'dino', price: 3 }] },
    ])
    await db.collection('analytics_events').insertOne({userId:'a', type:'pet.customize', createdAt, meta:{breed:'corgi'}})
    await db.collection('industry_events').insertOne({starOwnerId:'a', firstReportSparks: 20})
    const owners = async query => (await adminUsersPage(query)).users.map(u => u.id)
    assert.equal((await petMetrics()).owners, 0)
    assert.deepEqual(await owners({pet:'paid'}), [])
    const legacy = await getAdminUserDetail('a')
    assert.equal(legacy.beast, null)
    assert.deepEqual(legacy.wallet, {available: 17, earned: 20, spent: 0})
    assert.deepEqual(legacy.purchases, [])
    assert.deepEqual(legacy.events, [])
    assert.equal((await adminDaily(db,new Date(createdAt))).at(-1).activeUsers,0)
    assert.deepEqual(await listAdminEvents({type:'pet.customize'}), [])
    await db.collection('user_pets').updateOne({userId:'a'}, {$set:{
      beast:{}, packs:[{items:[],price:4,createdAt}], sparkRides:[{price:1,createdAt,ride:'surf'}],
    }})
    await db.collection('user_pets').updateOne({userId:'missing'}, {$set:{beast:{}}})
    const report = await petMetrics()
    assert.deepEqual([report.accounts, report.owners, report.buyers], [3, 1, 1])
    assert.deepEqual([report.drawSpend, report.rideSpend, report.marketSpend], [4, 1, 0])
    assert.equal(report.recent[0].displayName, '小雨')
    assert.equal(report.recent[0].spent, 5)
    assert.deepEqual(await owners({ pet: 'owned' }), ['a'])
    assert.deepEqual(await owners({ pet: 'paid', badge: 'custom' }), ['a'])
    assert.deepEqual(await owners({ pet: 'none' }), ['b','c'])
    const detail = await getAdminUserDetail('a')
    assert.deepEqual(detail.wallet, {available: 12, earned: 20, spent: 5})
    assert.deepEqual(detail.purchases.map(r => r.price), [4, 1])
    assert.ok(detail.beast.head)
    assert.doesNotMatch(JSON.stringify([report, detail, legacy]), /breed|wardrobe|adoption|corgi|dino|shiba|pet\.customize/i)
    await db.collection('user_pets').insertOne({userId:'c',updatedAt:createdAt,
      purchases:[{setId:'0000001',listingId:'test',price:9,createdAt}]})
    const after = await petMetrics()
    assert.equal(after.marketSpend,9)
    assert.equal(after.buyers,2)
    assert.ok((await owners({pet:'paid'})).includes('c'))
    assert.equal((await getAdminUserDetail('c')).purchases[0].label,'市场购入 #0000001')
  }))

test('跑酷日志只读小喷友，对局稳定分页，筛选与到账统计一致，不下发票据和轨迹', () =>
  withDatabase(async db => {
    useDb(db)
    const now = new Date()
    const before = days => new Date(+now - days * 86400000)
    await db.collection('users').insertMany([{id:'a', displayName:'账户名'}, {id:'b', displayName:'小周'}])
    await db.collection('user_cards').insertOne({userId:'a', displayName:'测试[玩家]', phone:'private'})
    await db.collection('game_entries').insertOne({userId:'a',joinedAt:now.toISOString()})
    await db.collection('user_pets').insertOne({userId:'a', breed:'shiba'})
    assert.equal((await gameLogs({},now)).total,0)
    const logs = db.collection('game_run_logs')
    await logs.insertMany([
      ...Array.from({length:13},(_,i)=>({
        _id:'r'+String(i).padStart(2,'0'), startedAt:now, userId:'a', track:0,
        seed:1, edges:[1], result:{state:'exit',meters:i*10,sparks:1,savedAt:now,seed:123},
      })),
      {_id:'r-b',startedAt:before(3),userId:'b',track:2,award:5,result:{state:'crash',meters:115,sparks:0}},
      {_id:'older',startedAt:before(12),userId:'b',track:0},
      {_id:'expired',startedAt:before(91),userId:'c',track:0},
    ])
    const first = await gameLogs({},now)
    assert.deepEqual([first.total,first.players,first.paid,first.best],[14,2,18,120])
    assert.equal(first.rows.length,12)
    assert.equal(first.rows[0].name,'测试[玩家]')
    assert.equal(first.rows[0].id,'r12')
    assert.doesNotMatch(JSON.stringify(first), /seed|edges|private|shiba/)
    const second = await gameLogs({page:2},now)
    assert.deepEqual(second.rows.map(r=>r.id),['r00','r-b'])
    assert.equal(second.rows[1].name,'小周')
    assert.equal(second.paid,18)
    for(const [filters,total] of [
      [{q:'[玩家]'},13],[{q:'.*'},0],[{q:'账户名'},13],[{q:'r00'},1],[{q:'b'},1],[{track:'0'},13],
      [{track:''},14],[{userId:'a',track:'2'},0],[{userId:'a',q:'小周'},0],[{status:'exit'},13],
      [{period:'24h'},13],[{period:'90d'},15],[{period:'30d',status:'pending'},1],
    ]) assert.equal((await gameLogs(filters,now)).total,total,JSON.stringify(filters))
  }))
