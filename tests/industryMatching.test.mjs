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
const hooks = loadServerModules(new Map([
  ['@server/db/mongo', connection], ['@server/search/embedding', vectors],
  ['@server/network/repository', moduleUrl('export const listPeerIds = async () => []')],
  ['@server/social/blocks', moduleUrl('export const hiddenUserIds = async () => new Set()')],
  ['../blocks', moduleUrl('export const hiddenUserIds = async () => new Set()')],
  ['../follows', moduleUrl('export const listFolloweeIds = async () => []')],
  ['./hydrate', moduleUrl('export const hydratePosts = async posts => posts.map(p => ({ ...p, author:{id:p.authorId} }))')],
  ['@server/career', moduleUrl("export const careerForCard = async () => ({ industryId: 'banking' })")],
  ['@server/social/posts/hydrate', moduleUrl('export const hydratePosts = async posts => posts.map(p => ({ ...p, author:{id:p.authorId} }))')],
  ['@server/llm/chatJson', moduleUrl('export const chatJsonCompletion = async () => null')],
]))
const { setDb } = await import(connection)
const { calls, availability } = await import(vectors)
const { classifyPostIndustries, matchEventIndustries, factSimilarity } = await import('../server/industry/matching.ts')
const { recordExtractedEvent, listIndustryEvents, getIndustryEventDetail, listMyStars, industryEventShifts, industryTrend } = await import('../server/industry/events.ts')
const { ingestBlogIntelligence } = await import('../server/industry/ingestBlog.ts')
const { attachLinkedEvents } = await import('../server/industry/postLinkedEvents.ts')
const { backfillIndustryMatches } = await import('../server/industry/backfill.ts')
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
    assert.deepEqual(ids, ['medical-device','hospital','ai-medical'])
    const matched = await matchEventIndustries(fact, quote, post('p').industryIds, 'p')
    assert.deepEqual(matched.industries.map(x => x.id), ['hospital', 'ai-medical'])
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
    assert.equal(updated.industryIds.length, 3)
    assert.ok(event.industryIds.length === 2 && !event.industryIds.includes('banking'))
    for (const id of event.industryIds) {
      assert.ok(updated.industryIds.includes(id))
      assert.equal((await listIndustryEvents(id)).length, 1)
      assert.equal((await listFeed({ viewerId:'viewer', mode:'industry', industryId:id })).posts[0].id, p.id)
    }
  }))

test('同一事件在两个行业及父行业可见，跨行业并发仅一颗 Star，分红和寿命只算一次', () =>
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
    const run = () => backfillIndustryMatches(db, { after:'', limit:10 })
    for (const mode of [false, 'post-only']) {
      availability(mode)
      await assert.rejects(run, /向量不可用/)
      assert.deepEqual((await posts.findOne({ id:p.id })).industryIds, ['hospital'])
      assert.equal((await listIndustryEvents('hospital')).length, 1)
    }
    availability(true)
    await posts.updateOne({ id:p.id }, { $set: { body: p.body + '未命中行业' } })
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
