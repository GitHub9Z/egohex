import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../scripts/load-server-modules.mjs'
import { withDatabase } from './helpers/mongo.mjs'

const moduleUrl = source => 'data:text/javascript,' + encodeURIComponent(source)
const connection = moduleUrl(`
  let db
  export const setDb = value => { db = value }
  export const mongoEnabled = () => true
  export const getDb = async () => db
`)
const vectors = moduleUrl(`
  let enabled = true
  export const availability = value => { enabled = value }
  export const embeddingSpec = () => enabled ? { model: 'fixture', version: '1' } : null
  export const embeddingHash = text => text
  export const calls = []
  export const embedTexts = async (texts, opts) => {
    calls.push({ purpose: opts.purpose, texts })
    if (enabled === 'post-only' && opts.purpose === 'event_industry_vector') return null
    return texts.map(text => {
      if (opts.purpose === 'industry_embedding_warm') {
        const name = text.split(' · ')[0].split(' / ').pop()
        if (name === '医院与临床') return [1,0,0,0]
        if (name === '医疗 AI') return [0,1,0,0]
        if (name === '银行') return [0,0,1,0]
        if (name === '医疗器械') return [0.5,0.5,0,0.707]
        return [0,0,0,-1]
      }
      if (text.includes('未命中行业')) return [-1,0,0,0]
      if (text.includes('无关')) return [0,0,0,1]
      if (text.includes('背景融资')) return [1,0.96,0.95,0]
      if (text.includes('专谈医院')) return [1,0,0,0]
      return [1,0.96,0,0]
    })
  }
`)
const mockLlm = moduleUrl(`
  let response
  export const setFacts = value => { response = value }
  export const chatJsonCompletion = async () => response
`)
const hooks = loadServerModules(new Map([
  ['@server/db/mongo', connection], ['@server/search/embedding', vectors],
  ['@server/network/repository', moduleUrl('export const listPeerIds = async () => []')],
  ['@server/social/blocks', moduleUrl('export const hiddenUserIds = async () => new Set()')],
  ['../blocks', moduleUrl('export const hiddenUserIds = async () => new Set()')],
  ['../follows', moduleUrl('export const listFolloweeIds = async () => []')],
  ['./hydrate', moduleUrl('export const hydratePosts = async posts => posts.map(p => ({ ...p, author:{id:p.authorId} }))')],
  ['@server/career', moduleUrl("export const careerForCard = async () => ({ industryId: 'banking' })")],
  ['@server/social/posts/hydrate', moduleUrl('export const hydratePosts = async posts => posts.map(p => ({ ...p, author:{id:p.authorId} }))')],
  ['@server/llm/chatJson', mockLlm],
  ['@server/llm/config', moduleUrl("export const resolveLlmConfig = () => ({ apiKey: 'fixture' })")],
]))
const { setDb } = await import(connection)
const { calls, availability } = await import(vectors)
const { classifyPostIndustries, matchEventIndustries, factSimilarity } = await import('../server/industry/matching.ts')
const { auditIndustryEvents } = await import('../server/industry/audit.ts')
const { recordExtractedEvent, extractionPassages, listIndustryEvents, getIndustryEventDetail, listMyStars, industryEventShifts, industryTrend } = await import('../server/industry/events.ts')
const { setFacts } = await import(mockLlm)
const { topicInfluenceOf } = await import('../server/influence/ledger.ts')
const { industryWork, runIndustryWork, processIndustryQueue, ingestBlogIntelligence } = await import('../server/industry/ingestBlog.ts')
const { attachLinkedEvents } = await import('../server/industry/postLinkedEvents.ts')
const { backfillIndustryMatches, queueMissingFacts } = await import('../server/industry/backfill.ts')
const { listFeed } = await import('../server/social/posts/feed.ts')
hooks.deregister()

const quote = '星河医院正式上线医疗影像辅助诊断系统'
const fact = {
  isEvent: true, title: '星河医院上线影像辅助诊断系统', eventType: 'product', entities: ['星河医院'],
  evidenceQuote: quote, occurredAt: '2026-12-01', summary: quote, confidence: 0.94, lifespanImpactMonths: -2,
}
const createdAt = '2026-12-01T08:00:00.000Z'
const post = (id, industryIds = ['hospital', 'ai-medical', 'banking']) => ({
  id, authorId: 'author-' + id, industryIds, visibility: 'public', createdAt, updatedAt: createdAt,
  body: quote + '。医院表示，未来将收集团队反馈，进一步评估该系统对影像分析质量、判断准确度和日常工作效率的影响。背景融资。', tags: [],
})

function fixture(run) {
  return withDatabase(async db => {
    setDb(db)
    availability(true)
    setFacts(null)
    const events = db.collection('industry_events')
    const posts = db.collection('posts')
    const links = db.collection('event_evidence')
    await events.createIndex({ dedupeKey: 1 }, { unique: true, sparse: true })
    await events.createIndex({ sourcePostId: 1 }, { unique: true, sparse: true })
    await links.createIndex({ eventId: 1, postId: 1 }, { unique: true })
    await run({ db, events, posts, links })
  })
}

test('长文分段向量覆盖末尾，摘要和证据双重匹配，不把背景行业挂给事件', () =>
  fixture(async () => {
    const body = '无关'.repeat(1900) + '背景融资'.repeat(300)
    const ids = await classifyPostIndustries({ body }, { purpose: 'long' })
    assert.ok(calls.find(c => c.purpose === 'long').texts.at(-1).endsWith('背景融资'))
    assert.equal(calls.filter(c => c.purpose === 'long').length, 1)
    assert.deepEqual(ids, ['medical-device','hospital','ai-medical','banking'])
    const matched = await matchEventIndustries(fact, quote, post('p').industryIds, 'p')
    assert.deepEqual(matched.industries.map(x => x.id), ['hospital', 'medical-device', 'ai-medical'])
    assert.equal(matched.source, 'vector')
    assert.equal((await matchEventIndustries(fact, '无关', ['hospital'], 'p')).industries.length, 0)
    availability(false)
    const fallback = await matchEventIndustries(fact, quote, ['other','tech','ai-medical','hospital'], 'p')
    assert.deepEqual(fallback.industries.map(x => x.id), ['ai-medical'])
    assert.equal(fallback.source, 'post')
  }))

test('长文末尾漏掉的行业由证据和事实共同补回，博客和时间轴共享补回的行业', () =>
  fixture(async ({ posts, events }) => {
    const p = post('tail', ['banking'])
    p.body = '背景融资'.repeat(1050) + quote
    await posts.insertOne(p)
    await recordExtractedEvent(p, fact)
    const event = await events.findOne({})
    const updated = await posts.findOne({ id:p.id })
    assert.equal(updated.industryIds.length, 4)
    assert.ok(event.industryIds.length === 3 && !event.industryIds.includes('banking'))
    for (const id of event.industryIds) {
      assert.ok(updated.industryIds.includes(id))
      assert.equal((await listIndustryEvents(id)).length, 1)
      assert.equal((await listFeed({ viewerId:'viewer', mode:'industry', industryId:id })).posts[0].id, p.id)
    }
  }))

test('同一事件在多个行业及父行业可见，跨行业并发仅一份首发奖励，分红和寿命只算一次', () =>
  fixture(async ({ db, posts, links, events }) => {
    const a = post('a', ['hospital'])
    const b = post('b', ['ai-medical'])
    await posts.insertMany([a,b])
    const ids = await Promise.all([a,b,a,b].map(p => recordExtractedEvent(p, fact)))
    assert.equal(new Set(ids).size, 1)
    assert.ok(ids[0])
    assert.equal(await events.countDocuments(), 1)
    const row = await events.findOne({})
    assert.equal(row.evidenceCount, 2)
    assert.equal(await links.countDocuments({ role: 'first' }), 1)
    assert.equal(await links.countDocuments({ role: 'co' }), 1)
    for (const industry of ['hospital','healthcare','ai-medical','tech']) {
      const list = await listIndustryEvents(industry)
      assert.deepEqual(list.map(e => e.id), [ids[0]])
      assert.ok(!('signature' in list[0]) && !('sourcePostId' in list[0]))
    }
    assert.deepEqual(await listIndustryEvents('finance'), [])
    await db.collection('influence_ledger').insertMany([a,b].map(p => ({
      postId:p.id,authorId:p.authorId,actorId:p.authorId,action:'publish',points:5,
    })))
    const stars = await listMyStars(row.starOwnerId)
    assert.equal(stars.items[0].event.firstReportSparks, 5)
    assert.deepEqual([stars.items.length, stars.topicInfluence, stars.dividend], [1,10,2])
    const other = row.industryId === 'hospital' ? 'ai-medical' : 'hospital'
    const shifts = await industryEventShifts()
    assert.equal(shifts.get(row.industryId), -2)
    assert.ok(!shifts.has(other))
    assert.equal((await industryTrend(other, 45)).length, 1)
    const detail = await getIndustryEventDetail(row.id, null)
    assert.equal(detail.posts.length, 2)
    assert.ok(!('matches' in detail.evidence[0]))
    assert.equal((await recordExtractedEvent(a, { ...fact, title: '不同标题' })), row.id)
  }))

test('同实体同日改写用向量合并，不混合不同日期、不同版本号和不同模型', () =>
  fixture(async ({ posts, events }) => {
    const a = post('a')
    const b = post('b')
    await posts.insertMany([a,b])
    const rewrite = { ...fact, title: '辅助诊断新系统在星河医院投入使用' }
    const [id, second] = await Promise.all([recordExtractedEvent(a, fact), recordExtractedEvent(b, rewrite)])
    assert.ok(id)
    assert.equal(second, id)
    assert.equal(await events.countDocuments(), 1)
    const row = await events.findOne({})
    const incoming = { ...row, title: '星河医院引入影像诊断助手' }
    assert.equal(factSimilarity(row, incoming, row.signature, { ...row.signature, version:'2' }), 0)
    for (const change of [{ title: '产品 2.0' }, { eventDate: '2026-12-02' }, { entities:['另一家医院'] }]) {
      assert.equal(factSimilarity(row, { ...incoming, ...change }, row.signature, row.signature), 0)
    }
    const generic = { ...row, title:'发布年度报告' }
    assert.equal(factSimilarity(generic, { ...generic, entities:['其他公司'] }, row.signature, row.signature), 0)
  }))

test('父行业只显示一次，同行发布不伪造内容标签，手选行业不被名片刷新覆盖', () =>
  fixture(async ({ db, posts }) => {
    const content = post('c', ['hospital','medical-device'])
    const peer = post('peer', ['banking'])
    await posts.insertMany([content,peer,{ ...post('private'), visibility:'friends' },post('other',['banking'])])
    await db.collection('user_cards').insertMany([
      {userId:'viewer',industryId:'banking'}, {userId:peer.authorId,industryId:'hospital'},
    ])
    await recordExtractedEvent(content, fact)
    assert.equal((await listIndustryEvents('healthcare')).length, 1)
    const opts = { viewerId:'viewer', mode:'industry', industryId:'healthcare', limit:1 }
    const first = await listFeed(opts)
    const second = await listFeed({ ...opts, cursor:first.nextCursor })
    const rows = [...first.posts,...second.posts]
    assert.equal(rows.length, 2)
    assert.equal(rows.find(p => p.id === 'c').industryMatch, 'content')
    const peerView = rows.find(p => p.id === 'peer')
    assert.deepEqual(peerView.industryIds, ['banking'])
    assert.equal(peerView.industryMatch, 'author')
    assert.equal(second.nextCursor, null)
  }))

test('短证据、过期任务、私密和删帖拦截，编辑撤回展示但保留首发和历史收益', () =>
  fixture(async ({ posts, links }) => {
    const p = post('edit')
    await posts.insertOne(p)
    for (const evidenceQuote of ['...', '与本文无关的事件', '医院']) {
      assert.equal(await recordExtractedEvent(p, { ...fact, evidenceQuote }), null)
    }
    assert.equal(await recordExtractedEvent({ ...p, visibility:'friends' }, fact), null)
    assert.equal(await recordExtractedEvent({ ...p, body:p.body+'旧版本' }, fact), null)
    const id = await recordExtractedEvent(p, fact)
    assert.ok(id)
    for (const change of [{ body: '已撤回' },{ visibility:'friends' },{ deletedAt:createdAt }]) {
      const next = { ...p,...change }
      await posts.replaceOne({ id:p.id }, next)
      await ingestBlogIntelligence(next, true)
      assert.equal((await listIndustryEvents('hospital')).length, 0)
      const copy = { ...next }
      await attachLinkedEvents([copy])
      assert.equal(copy.events, undefined)
      assert.equal((await listMyStars(p.authorId)).items.length, 1)
      await posts.replaceOne({ id:p.id }, p)
      await ingestBlogIntelligence(p, true)
      assert.equal((await listIndustryEvents('hospital')).length, 1)
    }
    assert.equal(await links.countDocuments(), 1)
  }))

test('历史单行业可读，补算可重跑且不修改原主行业、Star 或寿命', () =>
  fixture(async ({ db, posts, events, links }) => {
    const p = post('legacy', ['hospital'])
    await posts.insertOne(p)
    await events.insertOne({ ...fact, id:'old', industryId:'hospital', starOwnerId:p.authorId, impactMonths:-1,
      eventDate: '2026-12-01', createdAt, evidenceCount:1 })
    await links.insertOne({ postId:p.id, eventId:'old', role:'first', quote, createdAt })
    assert.deepEqual((await listIndustryEvents('hospital'))[0].industryIds, ['hospital'])
    for (let i = 0; i < 2; i++) await backfillIndustryMatches(db, { after:'',limit:10 })
    const legacy = await events.findOne({ id:'old' })
    assert.equal(legacy.industryId, 'hospital')
    assert.equal(legacy.impactMonths, -1)
    assert.ok(legacy.industryIds.includes('ai-medical'))
    assert.equal((await listIndustryEvents('tech')).length, 1)
    assert.equal((await listMyStars(p.authorId)).items.length, 1)
  }))

test('历史补算先校验两次向量请求，服务中断保留旧数据，明确无匹配才撤回旧标签与时间轴展示', () =>
  fixture(async ({ db, posts, events, links }) => {
    const p = post('legacy-no-hit', ['hospital'])
    await posts.insertOne(p)
    const id = await recordExtractedEvent(p, fact)
    assert.ok(id)
    const before = await posts.findOne({ id: p.id })
    const run = () => backfillIndustryMatches(db, { after:'', limit:10 })
    for (const mode of [false, 'post-only']) {
      availability(mode)
      await assert.rejects(run, /向量不可用/)
      assert.deepEqual((await posts.findOne({ id:p.id })).industryIds, before.industryIds)
      assert.equal((await listIndustryEvents('hospital')).length, 1)
    }
    availability(true)
    await posts.updateOne({ id:p.id }, { $set: { body: '已撤回原文，未命中行业' } })
    assert.equal((await run()).updated, 1)
    assert.equal((await run()).updated, 0)
    assert.equal((await posts.findOne({ id:p.id })).industryIds, undefined)
    assert.equal((await listIndustryEvents('hospital')).length, 0)
    assert.equal((await links.findOne({ eventId:id })).inactive, true)
    assert.equal((await events.findOne({ id })).starOwnerId, p.authorId)
    await posts.updateOne({ id:p.id }, { $set: { body: p.body } })
    await run()
    assert.deepEqual((await listIndustryEvents('hospital')).map(row => row.id), [id])
    assert.equal(await links.countDocuments({ eventId:id }), 1)
  }))

test('已有三个正文标签或没有标签时，真实引句仍能单独召回行业和原文', () =>
  fixture(async ({ posts }) => {
    for (const ids of [['banking', 'insurance', 'ai-infra'], []]) {
      const p = post('tail-' + ids.length, ids)
      p.body = '未命中行业'.repeat(500) + quote
      await posts.insertOne(p)
      assert.ok(await recordExtractedEvent(p, fact))
      const saved = await posts.findOne({ id: p.id })
      assert.ok(saved.eventIndustryIds.includes('hospital'))
      assert.deepEqual(saved.industryIds, [...ids,'hospital','medical-device','ai-medical'])
    }
    const page = await listFeed({ viewerId: 'viewer', mode: 'industry', industryId: 'hospital' })
    assert.equal(page.posts.length, 2)
    assert.ok(page.posts.every(p => p.industryMatch === 'content'))
  }))

test('按服务端公开时间确认首发，不能靠补录历史发布日期或先完成抽取抢占', () =>
  fixture(async ({ posts, links, events }) => {
    const early = { ...post('early'), publicRevisionAt: createdAt }
    const late = { ...post('late'), createdAt: '2018-01-01T00:00:00.000Z', publicRevisionAt: '2026-12-01T12:00:00.000Z' }
    await posts.insertMany([early,late])
    const id = await recordExtractedEvent(late, fact)
    assert.equal(await recordExtractedEvent(early, fact), id)
    await recordExtractedEvent(late, fact)
    assert.equal((await events.findOne({ id })).starOwnerId, early.authorId)
    assert.equal((await links.findOne({ eventId: id, role: 'first' })).postId, early.id)
    assert.equal(await links.countDocuments({ role:'first' }), 1)
  }))

test('持久任务区分向量失败、抽取失败与无事件，租约和新版正文阻止重复任务', () =>
  fixture(async ({ posts, events }) => {
    const p = { ...post('retry', []), industryWork: industryWork(false, true) }
    await posts.insertOne(p)
    const run = () => runIndustryWork(p.id, p.industryWork.id)
    const work = async () => (await posts.findOne({ id: p.id })).industryWork
    const fresh = async () => {
      p.industryWork = industryWork(false, true)
      await posts.updateOne({ id: p.id }, { $set: { industryWork: p.industryWork } })
    }
    availability(false)
    await Promise.all([run(),run()])
    assert.equal((await work()).attempts, 1)
    assert.equal((await work()).reason, 'post_vectors_unavailable')
    assert.equal((await work()).status, 'failed')
    assert.equal((await work()).next, undefined)
    availability(true)
    await posts.updateOne({ id: p.id }, { $set: { 'industryWork.next': new Date(0) } })
    await run()
    assert.equal((await work()).attempts, 1)
    assert.equal((await work()).reason, 'post_vectors_unavailable')
    await fresh()
    await run()
    assert.equal((await work()).reason, 'event_extract_failed')
    await fresh()
    setFacts({ events: [{ isEvent: true, title: '缺少引句的损坏响应' }] })
    await run()
    assert.equal((await work()).reason, 'event_extract_failed')
    setFacts({ events: [fact] })
    availability('post-only')
    await fresh()
    await run()
    assert.equal((await work()).reason, 'event_vectors_unavailable')
    assert.equal(await events.countDocuments(), 0)
    availability(true)
    await fresh()
    setFacts({ events: [] })
    await run()
    assert.equal((await work()).status, 'no_event')
    assert.equal((await work()).next, undefined)
    const newJob = industryWork(true, false)
    await posts.updateOne({ id: p.id }, { $set: { industryWork: newJob } })
    await run()
    assert.equal((await work()).attempts, 0)
  }))

test('旧重试、超时中断和发文时已失败的分类都不向模型重新发请求', () =>
  fixture(async ({ posts }) => {
    const jobs = ['retry', 'running'].map(status => ({
      ...post(status), industryWork: {
        ...industryWork(false, true), attempts: 1, status, next: new Date(0), token: 'old',
      },
    }))
    jobs.push({ ...post('vectors'), industryWork: industryWork(false, 'unavailable') })
    await posts.insertMany(jobs)
    const n = calls.length
    await processIndustryQueue()
    await processIndustryQueue()
    for (const job of jobs) {
      await runIndustryWork(job.id, job.industryWork.id)
      const { industryWork: work } = await posts.findOne({ id: job.id })
      assert.equal(work.attempts, 1)
      assert.equal(work.status, 'failed')
      assert.equal(work.next, undefined)
      assert.equal(work.token, undefined)
    }
    assert.equal(calls.length, n)
  }))

test('同一日报可归档多个事实，重复引句、错误的主体、否定词和数字不入库，分红不翻倍', () =>
  fixture(async ({ db, posts, events, links }) => {
    const other = '明月医院正式发布新一代门诊排班系统'
    const p = { ...post('daily'), industryWork: industryWork(false, false) }
    p.body += other
    await posts.insertOne(p)
    setFacts({ events: [fact, fact, { ...fact, title:other, evidenceQuote:other, summary:other, entities:['明月医院'] }] })
    await runIndustryWork(p.id,p.industryWork.id)
    assert.equal((await posts.findOne({id:p.id})).industryWork.status,'complete')
    assert.equal(await events.countDocuments(),2)
    assert.equal(await links.countDocuments(),2)
    for (const change of [{ entities:['其他公司'] }, { title:'星河医院并未上线影像系统' },
      { title:'星河医院上线50套影像系统' }, { occurredAt:'2027-12-01' }]) {
      assert.equal(await recordExtractedEvent(p, { ...fact, ...change }),null)
    }
    const ids = await events.distinct('id')
    const credit = points => db.collection('influence_ledger').insertOne({postId:p.id,points,createdAt:'2026-12-02T10:00:00.000Z'})
    await credit(11)
    const totals = await topicInfluenceOf(db,ids)
    assert.equal([...totals.values()].reduce((a,b)=>a+b),11)
    assert.equal((await topicInfluenceOf(db,[ids[0]])).get(ids[0]),totals.get(ids[0]))
    await links.updateOne({eventId:ids[0]},{$set:{inactive:true,inactiveAt:'2026-12-03T10:00:00.000Z'}})
    await db.collection('influence_ledger').insertOne({postId:p.id,points:3,createdAt:'2026-12-04T10:00:00.000Z'})
    const after = await topicInfluenceOf(db,ids)
    assert.equal(after.get(ids[0]),totals.get(ids[0]))
    assert.equal(after.get(ids[1]),totals.get(ids[1])+3)
  }))

test('隐藏、无来源和已失去主行业支持的事件不影响寿命，超过 200 条时走势终点仍与概览相同', () =>
  fixture(async ({ posts, events, links }) => {
    const p = post('origin')
    await posts.insertOne(p)
    const base = { industryId:'hospital', eventDate:'2026-12-01', createdAt, impactMonths:1 }
    const rows = Array.from({length:201},(_,i)=>({...base,id:'ev'+String(i).padStart(3,'0'),impactMonths:i===200?3:i%2?1:-1}))
    await events.insertMany([...rows,{...base,id:'orphan'},{...base,id:'hidden',timelineHidden:true},
      {...base,id:'unsupported',industryIds:['ai-medical']}])
    await links.insertMany([...rows.map(r=>r.id),'hidden','unsupported'].map(eventId=>({eventId,postId:p.id,quote})))
    const shift = (await industryEventShifts()).get('hospital')
    assert.equal(shift,3)
    const points = await industryTrend('hospital',45)
    assert.equal(points.at(-1).months,45+shift)
    assert.equal(points.length,202)
    await posts.updateOne({id:p.id},{$set:{deletedAt:createdAt}})
    assert.equal((await industryEventShifts()).size,0)
    assert.deepEqual(await listIndustryEvents('hospital'),[])
  }))

test('同行补位不会挤掉较早的正文，分页重验私密权限，游标绑定用户，同行名片无 2000 人截断', () =>
  fixture(async ({ db, posts }) => {
    const cards = db.collection('user_cards')
    await cards.insertMany(Array.from({length:2001}, (_,i)=>({userId:'peer'+i,industryId:'hospital'})))
    const docs = Array.from({length:20},(_,i)=>({...post('peer-'+i,['banking']),authorId:'peer2000'}))
    await posts.insertMany([...docs,{...post('content',['hospital']),createdAt:'2026-10-01T00:00:00.000Z'}])
    const opts = { viewerId:'v1',mode:'industry',industryId:'hospital' }
    const page = await listFeed(opts)
    assert.equal(page.posts[0].id,'content')
    assert.equal(page.posts.filter(p=>p.industryMatch==='author').length,4)
    assert.equal((await listFeed({...opts,viewerId:'v2',cursor:page.nextCursor})).posts.length,0)
    const ids = new Set(page.posts.map(p=>p.id))
    const hidden = docs.find(doc=>!ids.has(doc.id))
    await posts.updateOne({id:hidden.id},{$set:{visibility:'friends'}})
    let cursor = page.nextCursor
    while(cursor) {
      const more = await listFeed({...opts,cursor})
      for(const row of more.posts){
        assert.ok(!ids.has(row.id) && row.id!==hidden.id)
        ids.add(row.id)
      }
      cursor = more.nextCursor
    }
    assert.equal(ids.size,20)
  }))

test('历史漏抽任务先预览，排除好友帖、转载和已有证据，补抽不抢首发', () =>
  fixture(async ({ db, posts, events, links }) => {
    const old = post('old')
    await posts.insertMany([old, { ...post('friends'), visibility:'friends' },
      { ...post('repost'), repostOf:'old' }, post('has-link')])
    await links.insertOne({postId:'has-link',eventId:'legacy',inactive:true})
    const queue = apply => queueMissingFacts(db,{after:'',limit:20,apply})
    assert.deepEqual(await queue(false),{eligible:1,queued:0,after:'old'})
    assert.equal(await posts.countDocuments({industryWork:{$exists:true}}),0)
    assert.equal((await queue(true)).queued,1)
    assert.equal((await queue(true)).queued,0)
    setFacts({events:[fact]})
    await runIndustryWork(old.id,(await posts.findOne({id:old.id})).industryWork.id)
    const row = await events.findOne({})
    assert.ok(row && !row.starOwnerId)
    assert.equal((await listIndustryEvents('hospital')).length,1)
    const fresh = { ...post('fresh'), publicRevisionAt: createdAt }
    await posts.insertOne(fresh)
    assert.equal(await recordExtractedEvent(fresh,fact),row.id)
    assert.equal((await events.findOne({})).starOwnerId,fresh.authorId)
  }))

test('重新编辑可抽取新事件，旧事实撤回后不得二次领 Star，模型故障期间旧引句照样撤回', () =>
  fixture(async ({ posts,events,links }) => {
    const p = post('edited')
    await posts.insertOne(p)
    const old = await recordExtractedEvent(p,fact)
    const other = '明月医院正式发布新一代门诊排班系统'
    const work = industryWork(true,true)
    await posts.updateOne({id:p.id},{$set:{body:p.body.replace(quote,other),industryWork:work}})
    availability(false)
    await runIndustryWork(p.id,work.id)
    assert.equal((await links.findOne({eventId:old})).inactive,true)
    assert.equal((await listIndustryEvents('hospital')).length,0)
    availability(true)
    setFacts({ events:[{...fact,title:other,summary:other,evidenceQuote:other,entities:['明月医院']}] })
    const edit = industryWork(true, true)
    await posts.updateOne({id:p.id},{$set:{industryWork:edit}})
    await runIndustryWork(p.id,edit.id)
    assert.equal(await events.countDocuments(),2)
    assert.equal((await listIndustryEvents('hospital'))[0].title,other)
    assert.equal((await listMyStars(p.authorId)).items.length,1)
  }))

test('行业正文重排结合向量分数、已读和近期作者，多个候选窗口翻页不重不漏', () =>
  fixture(async ({ db,posts }) => {
    const docs = Array.from({length:87}, (_,i)=>({
      ...post('content-'+String(i).padStart(3,'0'),['hospital']),
      authorId:i>=80?'same':'other-'+i,
      industryScores:[{id:'hospital',similarity:i===45?0.97:i===86?0.99:0.50}],
    }))
    await posts.insertMany(docs)
    await db.collection('post_views').insertOne({postId:docs[86].id,userId:'viewer',createdAt})
    const opts = {viewerId:'viewer',mode:'industry',industryId:'hospital',limit:20}
    let result = await listFeed(opts)
    assert.equal(result.posts[0].id,docs[45].id)
    assert.notEqual(result.posts[1].author.id,result.posts[2].author.id)
    const seen = []
    for (;;) {
      seen.push(...result.posts.map(p=>p.id))
      if (!result.nextCursor) break
      result = await listFeed({...opts,cursor:result.nextCursor})
    }
    assert.equal(seen.length,docs.length)
    assert.deepEqual(new Set(seen),new Set(docs.map(p=>p.id)))
  }))

test('正文和事件都保留第四个达标行业，重算后可从该行业访问文章和事件',()=>fixture(async({db,posts,events})=>{
  const title='星河医院正式上线影像辅助系统并披露背景融资'
  const p={...post('four',[]),body:title,industryWork:industryWork(false,true)}
  await posts.insertOne(p)
  setFacts({events:[{...fact,title,summary:title,evidenceQuote:title}]})
  await runIndustryWork(p.id,p.industryWork.id)
  for (let i=0;i<2;i++){
    const saved=await posts.findOne({id:p.id})
    const event=await events.findOne({})
    const expected=['hospital','medical-device','ai-medical','banking']
    assert.deepEqual(saved.industryIds,expected)
    assert.deepEqual(saved.eventIndustryIds.slice().sort(),expected.slice().sort())
    assert.equal(saved.industryScores.length,4)
    assert.deepEqual(event.industryIds.slice().sort(),expected.slice().sort())
    assert.deepEqual((await listIndustryEvents('banking')).map(e=>e.id),[event.id])
    assert.equal((await listFeed({viewerId:'viewer',mode:'industry',industryId:'banking'})).posts[0].id,p.id)
    await backfillIndustryMatches(db,{after:'',limit:10})
  }
}))

test('短讯同一原句可包含多个事实，同公司不同产品不串档，重复投递只保留一份证据',()=>fixture(async({posts,events,links})=>{
  const second='星河医院启用门诊排班平台'
  const sentence=quote+'，同时'+second+'。'
  const p={...post('short'),body:sentence,industryWork:industryWork(false,false)}
  await posts.insertOne(p)
  const one={...fact,evidenceQuote:sentence}
  const two={...one,title:second,summary:second}
  setFacts({events:[{...one,confidence:.6},two,one]})
  await runIndustryWork(p.id,p.industryWork.id)
  assert.equal((await posts.findOne({id:p.id})).industryWork.status,'complete')
  assert.equal(await events.countDocuments(),2)
  await Promise.all([recordExtractedEvent(p,two),recordExtractedEvent(p,one)])
  assert.equal(await events.countDocuments(),2)
  assert.equal(await links.countDocuments(),2)
  assert.deepEqual(new Set(await events.distinct('title')),new Set([one.title,two.title]))
}))

test('长文分段覆盖切点，十一条独立事实入库，跨段重复事实只记一次',()=>fixture(async({posts,events,links,db})=>{
  const facts=Array.from({length:11},(_,i)=>{
    const title='星河医院发布影像诊断系统 '+(i+1)+'.0'
    return {...fact,title,summary:title,evidenceQuote:title}
  })
  const body='引言'.repeat(748)+facts.map(f=>f.title).join('。')+'。'+'补充'.repeat(1100)+facts[10].title
  const parts=extractionPassages(body)
  assert.ok(parts.length>1&&parts.every(t=>t.length<=1500))
  assert.ok(facts.every(f=>parts.some(text=>text.includes(f.evidenceQuote))))
  const p={...post('long'),body,industryWork:industryWork(false,false)}
  await posts.insertOne(p)
  setFacts({events:[...facts,facts[10]]})
  await runIndustryWork(p.id,p.industryWork.id)
  assert.equal(await events.countDocuments(),11)
  assert.equal(await links.countDocuments(),11)
  assert.equal((await auditIndustryEvents(db)).atLeastTenEvents,1)
}))

test('同日繁忙时仍查到 160 条以外的改写来源，推断日期跨日并发复用首发',()=>fixture(async({posts,events,links})=>{
  const p=post('early'), later=post('after')
  const next={...post('next'),createdAt:'2026-12-02T12:00:00.000Z'}
  await posts.insertMany([p,later,next])
  const first=await recordExtractedEvent(p,fact)
  await events.insertMany(Array.from({length:175},(_,n)=>({
    id:'other-'+n,title:'其他机构公告 '+n,eventDate:'2026-12-01',eventType:'product',
    createdAt:'2099-01-01',entities:['不同公司'],industryId:'hospital'
  })))
  const report={...fact,title:'星河医院影像辅助诊断系统正式投入使用'}
  const [a,b]=await Promise.all([recordExtractedEvent(later,report),
    recordExtractedEvent(next,{...report,occurredAt:'2026-12-02',timePrecision:'inferred'})])
  assert.equal(a,first)
  assert.equal(b,first)
  assert.equal(await links.countDocuments({eventId:first}),3)
  assert.equal(await events.countDocuments(),176)
}))

test('只读检查区分无任务、无事实、失联和历史重复，不修改旧记录',()=>fixture(async({db,posts,events})=>{
  const p=post('audit')
  await posts.insertMany([p,{...post('no'),industryWork:{status:'no_event'}},
    {...post('lost'),industryWork:{status:'complete'}},{...post('private'),visibility:'friends'},
    {...post('unprocessed'),body:quote}])
  await recordExtractedEvent(p,fact)
  const row=await events.findOne({},{projection:{_id:0,dedupeKey:0}})
  await events.insertMany([{...row,id:'legacy'},{...row,id:'legacy2',title:'星河医院影像诊断系统投入运行'}])
  const stats=await auditIndustryEvents(db)
  assert.equal(stats.publicBlogs,4)
  assert.equal(stats.exactPairs,1)
  assert.equal(stats.similarPairs,2)
  assert.equal(stats.completeWithoutEvent,1)
  assert.equal(stats.noEvent,1)
  assert.equal(stats.unqueued,1)
  assert.equal(stats.shortWithoutEvent,1)
  assert.equal(await events.countDocuments(),3)
}))
