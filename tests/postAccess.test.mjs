import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../scripts/load-server-modules.mjs'
import { withDatabase } from './helpers/mongo.mjs'

const mod = s => 'data:text/javascript,' + encodeURIComponent(s)
const connection = mod(`
  let db
  export const setDb = value => { db = value }
  export const mongoEnabled = () => true
  export const getDb = async () => db
`)
const calls = mod(`
  export const requests = []
  export const embeddingSpec = () => null
  export const embeddingHash = value => value
  export const embedTexts = async () => { requests.push('embed'); return null }
  export const buildLinkCards = async () => { requests.push('cards'); return [] }
  export const attachLinkImages = async () => []
  export const chatJsonCompletion = async () => { requests.push('extract'); return null }
`)
const hooks = loadServerModules(new Map([
  ['@server/db/mongo', connection], ['@server/search/embedding', calls], ['./embedding', calls],
  ['@server/news/linkImage', calls], ['@server/llm/chatJson', calls],
  ['@server/network/repository', mod("export const listPeerIds = async () => ['a']; export const disconnectUsers = async () => {}")],
  ['@server/network/people', mod("export const resolvePeople = async ids => new Map(ids.map(id=>[id,{name:id,image:''}]))")],
  ['@server/network/connectionGraph', mod('export const loadAllConnections = async () => []; export const buildAdjacency = () => new Map()')],
  ['@server/career', mod("export const careerForCard = async () => null; export const scheduleCareerRefresh = () => {}; export const recordCareerEvent = async () => {}")],
  ['@server/search/postEmbeddings',mod("export const deletePostEmbedding = async () => {}; export const schedulePostEmbedding = () => {}; export const searchPostVectors = async () => { throw Error('unexpected search') }")],
  ['@server/games/generate',mod("export const generateGame = () => null")],
  ['@server/games/contest',mod("export const createGameContest = async () => {}")],
  ['@server/uploads/store',mod("export const filterOwnedUploadUrls = async () => []")],
  ['@server/rateLimit',mod("export const rateLimit = async () => true; export const DAY = 86400000")],
  ['./engagement',mod("export const recordEarning = () => {}; export const recordEngagement = () => {}; export const recordPublishEarning = () => {}")],
]))
const { setDb } = await import(connection)
const { requests } = await import(calls)
const { createPost, createRepost, updatePost } = await import('../server/social/posts/write.ts')
const { reviewReport } = await import('../server/moderation/store.ts')
const { hydratePosts } = await import('../server/social/posts/hydrate.ts')
const { listIndustryEvents } = await import('../server/industry/events.ts')
const { emptyGuideDraft, isGuideInputComplete } = await import('../src/lib/profileGuideSteps.ts')
const { listFeed } = await import('../server/social/posts/feed.ts')
const { changePreferences, readPreferences } = await import('../server/social/posts/preferences.ts')
hooks.deregister()

const fixture = fn => withDatabase(async db => {
  setDb(db)
  requests.length = 0
  await db.collection('user_cards').insertMany(['a','b','c'].map(userId=>({userId,displayName:userId})))
  const now = new Date().toISOString()
  const post = { id:'origin', authorId:'a', type:'note', visibility:'public', images:[], tags:[],
    createdAt:now, updatedAt:now, body:'这是一条公开的行业事实，之后要修改权限', industryIds:['hospital'] }
  await db.collection('posts').insertOne(post)
  await db.collection('industry_events').insertOne({ id:'event', industryId:'hospital', starOwnerId:'a', eventDate:now.slice(0,10) })
  await db.collection('event_evidence').insertOne({ eventId:'event', postId:post.id, quote:post.body, role:'first' })
  await fn(db,post)
})

test('全部页在分页前按用户过滤行业、下级行业和事件标签，关注和主页独立，允许恢复', () =>
  fixture(async (db, post) => {
    const { _id, ...base } = post
    await db.collection('posts').insertMany([
      {...base,id:'mixed',industryIds:['software','hospital']},
      {...base,id:'event',industryIds:[],eventIndustryIds:['hospital']},
      {...base,id:'child',industryIds:['web-frontend']},
      {...base,id:'mine',authorId:'b'},
      {...base,id:'blank',industryIds:[]},
    ])
    await db.collection('follows').insertOne({followerId:'b',followeeId:'a'})
    const page = (viewerId,mode='discover',limit=20) => listFeed({viewerId,mode,limit,authorId:'a'})
    const ids = async (...args) => (await page(...args)).posts.map(p=>p.id).sort()
    const block = (postId,...industries) => changePreferences('b',{postId,industries,restore:false})
    await assert.rejects(block('origin','software'),{status:409})
    await assert.rejects(block('mine','hospital'),{status:404})
    await block('event','hospital')
    await block('origin','hospital')
    assert.deepEqual((await readPreferences('b')).industries,['hospital'])
    assert.deepEqual(await ids('b','discover',3),['blank','child','mine'])
    assert.deepEqual(await ids('b','author'),['blank','child','event','mixed','origin'])
    assert.equal((await ids('b','following')).length,6)
    for (const viewer of ['c',null]) assert.equal((await ids(viewer)).length,6)
    await block('mixed','software')
    await block('blank')
    assert.deepEqual(await ids('b'),['mine'])
    await changePreferences('b',{industries:['software','hospital'],restore:true})
    assert.equal((await ids('b')).length,5)
    await changePreferences('b',{industries:[],postId:'blank',restore:true})
    assert.equal((await ids('b')).length,6)
  }))

test('邀请流程留空简介，必须由用户填写', () => {
  const draft = { ...emptyGuideDraft(), displayName:'林', province:'浙江省', location:'杭州市' }
  assert.equal(draft.bio,'')
  assert.equal(isGuideInputComplete(draft,'invite'),false)
  assert.equal(isGuideInputComplete({...draft,bio:'我在做独立咖啡品牌，想认识同行'},'invite'),true)
})

test('私密博客跳过行业向量和外链抓取，不向前端返回任务或相似度字段', () =>
  fixture(async (db) => {
    const result = await createPost('b',{type:'note', visibility:'friends',body:'好友的日记 https://example.org/private'})
    assert.deepEqual(requests,[])
    assert.equal(result.industryPending,undefined)
    const doc = await db.collection('posts').findOne({id:result.id})
    assert.equal(doc.industryWork,undefined)
    const [p] = await hydratePosts([{...doc,industryWork:{id:'work',token:'token',status:'running'},
      industryScores:[],eventIndustryIds:[],similarity:{postId:'other',score:1}}],'b')
    assert.equal(p.industryPending,true)
    for (const key of ['industryWork','industryScores','eventIndustryIds','similarity']) assert.ok(!(key in p))
  }))

test('从公开改为好友后，好友也不能公开转发，所有历史引用立即隐藏', () =>
  fixture(async (db,p) => {
    const repost = await createRepost(p.id,'b')
    assert.equal(repost.repost.body,p.body)
    await updatePost(p.id,'a',{visibility:'friends'})
    await assert.rejects(createRepost(p.id,'b'),/仅可转发公开博客/)
    const doc = await db.collection('posts').findOne({id:repost.id})
    for (const viewer of [null,'b','c']) assert.equal((await hydratePosts([doc],viewer))[0].repost,undefined)
    assert.equal(await db.collection('event_evidence').countDocuments({inactive:true}),1)
    assert.equal((await listIndustryEvents('hospital')).length,0)
    assert.deepEqual(requests,[])
  }))

test('公开引用复核双向屏蔽，审核隐藏与作者撤回共用证据处理', () =>
  fixture(async (db,p) => {
    const repost = await createRepost(p.id,'b')
    const doc = await db.collection('posts').findOne({id:repost.id})
    await db.collection('user_blocks').insertOne({blockerId:'a',blockedId:'c'})
    assert.equal((await hydratePosts([doc],'c'))[0].repost,undefined)
    await assert.rejects(createRepost(p.id,'c'),/不存在或已删除/)
    await db.collection('reports').insertOne({id:'r',postId:p.id})
    await reviewReport('r','hide')
    assert.equal((await db.collection('event_evidence').findOne({})).inactive,true)
    assert.equal((await db.collection('industry_events').findOne({})).timelineHidden,true)
    assert.equal((await db.collection('posts').findOne({id:p.id})).industryWork.status,'withdrawn')
    assert.equal((await hydratePosts([doc],null))[0].repost,undefined)
  }))
