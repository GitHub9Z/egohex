import assert from 'node:assert/strict'
import { loadServerModules } from '../scripts/load-server-modules.mjs'
import test from 'node:test'
import { DEFAULT_PIXEL_PET } from '../src/lib/pixelPet.ts'
import { withDatabase } from './helpers/mongo.mjs'

// Resolve the store's Next aliases in Node. Only the DB connection is replaced,
// so these tests never initialize or run migrations on the application's DB.
const connection = 'data:text/javascript,' + encodeURIComponent(`
  let db
  export const useDb = value => { db = value }
  export const getDb = async () => db
  export const mongoEnabled = () => true
`)
const hooks = loadServerModules(new Map([['@server/db/mongo', connection]]))
const automation = await import('../server/automation/tasks.ts')
const { useDb } = await import(connection)
const { getUserPet, getPetWallet, getAuthorPets, saveUserPet, getBeast, changeBeast } = await import('../server/pet/store.ts')
const { claimInterest } = await import('../server/pet/interest.ts')
const { issueCodes,redeemCode,recentCodes } = await import('../server/pet/cdk.ts')
const { authoritiesByUser } = await import('../server/influence/ledger.ts')
const { gatherings } = await import('../server/network/gatherings.ts')
const { ENGINES,wake } = await import('../src/components/star-beast/jetEngines.ts')
const {claimTask,takeNotices}=await import('../server/pet/tasks.ts')
const {sparkHistory}=await import('../server/pet/history.ts')
const { starProgress, rewardedAtlas,awardDaily,awardInvite } = await import('../server/pet/rewards.ts')
const { EXHIBIT, layers, artBounds } = await import('../src/components/star-beast/pixelArt.ts')
const { INLAYS } = await import('../src/components/star-beast/inlays.ts')
const { JETS, jetPaths } = await import('../src/components/star-beast/jets.ts')
const { flightPoint, flightDeck, maneuvers } = await import('../src/components/star-beast/flightPath.ts')
const { rankedParts,initialPartOdds,combinationKey, drawSets, makeSet, setLook, SCENE_PRICES } = await import('../src/lib/jetSets.ts')
const { changeMarket, marketPage, tradeHistory } = await import('../server/pet/market.ts')
const { CARDS, themeLooks, THEMES, SLOTS, INVENTORY, wear, STARTER, partName, restoreLook, ownedCards } = await import('../src/lib/starBeast.ts')
const { logLaunch, logProgress } = await import('../server/pet/runLog.ts')
const { gameLogs } = await import('../server/admin/gameLogs.ts')
const { startRun: lobbyTicket, finishRun, claimRun } = await import('../server/pet/jetRun.ts')
// Simulated rounds below start immediately, with an injected server clock.
async function startRun(id, now = new Date(), track = 0) {
  const ticket = await lobbyTicket(id, now)
  assert.ok(await logLaunch(id, ticket.id, track, now))
  return ticket
}
const { createJetInput } = await import('../src/lib/jetInput.ts')
const { ACTION_INTERVAL, CHARGE, SKILLS, applyAction, activeSkill } = await import('../src/lib/jetSkills.ts')
const { GOAL, HZ, HANDS, handRank, gateCard, guarding, rushing, canMount, METRE, MOUNT_GUARD, settleFlight, dayUnits, BLINK_COOLDOWN, MAX_SEGMENT, flightCredit, flightUnits, isRunCheckpoint, TRACKS, LASER_WARN, LASER_ON, replaySegment, runOdds, runPrize, LOT_SIZE, newRun, advance, replay, speed, replayRun, PILOT_X, FLOOR, MISSILE_LOCK, blinkTarget, startPower } = await import('../src/lib/jetRun.ts')
const { dragonSkin, rideById, rollRides, RIDES, MILESTONES, earnedSkins } = await import('../src/lib/jetMounts.ts')
const { CAREER_DROPS, careerPool } = await import('../src/lib/careerDrops.ts')
const { atlasIndustries } = await import('../src/lib/industryAtlas.ts')
const {exitOpen,exitCenter,canExtract,advanceHunt,BAG_SIZE,EXIT_SPAN,EXIT_HALF_HEIGHT,exitDirection,makeCache}=await import('../src/lib/jetLoot.ts')
const {readVault,changeVault}=await import('../server/pet/treasures.ts')
const {deposit,emptyVault,updateVault,vaultYield,TREASURE_IDS,treasure}=await import('../src/lib/treasures.ts')
hooks.deregister()

function shop(earned, run) {
  return withDatabase(async db => {
    useDb(db)
    await db.collection('user_pets').createIndex({ userId: 1 }, { unique: true })
    await db.collection('user_pets').createIndex({ 'packs.items.parts': 1 }, { unique:true,sparse:true })
    await db.collection('industry_events').insertMany([
      ...Array.from({ length: earned }, (_, i) => ({ id: 'e' + i, starOwnerId: 'owner' })),
      { id: 'removed', starOwnerId: 'owner', deletedAt: 'yesterday' },
      { id: 'other', starOwnerId: 'other' },
    ])
    await run(db)
  })
}

const suit = { ...DEFAULT_PIXEL_PET, outfit: 'dino', accessory: 'bow' }
const buy = (pet, expectedPrice, adoptionPrice) => saveUserPet('owner', pet, { expectedPrice, adoptionPrice })
const adopt = (breed, price) => buy({ ...DEFAULT_PIXEL_PET, breed }, price, price)

test('只用有效首发 火花，拒绝伪造权益、低价、越级、陌生商品和超支，不发布试穿造型', () =>
  shop(3, async db => {
    const state = await getUserPet('owner')
    assert.equal(state.wallet.available, 3)
    assert.equal(state.pet, null)
    await assert.rejects(saveUserPet('owner', { ...suit, wardrobe: [{ id: 'dino' }], owned: ['bow'] }), { status: 403 })
    await assert.rejects(buy({ ...suit, outfit: 'fake' }, 1), { status: 400 })
    await assert.rejects(buy({ ...suit, evolution: 'star' }, 4), { status: 400 })
    await assert.rejects(buy(suit, 0, 0), { status: 409 })
    await assert.rejects(buy(suit, 1), { status: 409 })
    await assert.rejects(buy({ ...suit, available: 500 }, 4, 0), { status: 409 })
    assert.equal(await db.collection('user_pets').countDocuments(), 0)
  }))

test('并发购买整套只扣一次，保留分红和归属，换品种免费复穿，博客不含账单', () =>
  shop(7, async db => {
    await db.collection('event_evidence').insertOne({ eventId: 'e0', postId: 'p' })
    await db.collection('influence_ledger').insertOne({ postId: 'p', action: 'publish', points: 5, authorId: 'other' })
    const initial = await getUserPet('owner')
    const receipts = await Promise.all(Array.from({ length: 6 }, () => buy(suit, 4, 0)))
    const expected = { earned: 7, spent: 4, available: 3, owned: ['dino', 'bow'], breeds: ['shiba'] }
    for (const result of receipts) assert.deepEqual(result.wallet, expected)
    assert.equal(initial.influence, 1)
    assert.equal((await getUserPet('owner')).influence, initial.influence)
    assert.deepEqual(await getPetWallet('owner', 7), expected)
    assert.deepEqual(await getPetWallet('owner'), expected, '我的页面余额与消费后的商店一致')
    assert.equal(await db.collection('industry_events').countDocuments({ starOwnerId: 'owner' }), 8)
    await saveUserPet('owner', DEFAULT_PIXEL_PET)
    assert.equal((await buy(suit, 4)).pet.outfit, 'none', '迟到的重试不覆盖新造型')
    await assert.rejects(saveUserPet('owner', { ...suit, breed: 'tuxedo' }), { status: 403 })
    await adopt('tuxedo', 2)
    const next = await saveUserPet('owner', { ...suit, breed: 'tuxedo' })
    assert.equal(next.pet.species, 'cat')
    assert.deepEqual(next.wallet, { ...expected, spent: 6, available: 1, breeds: ['shiba', 'tuxedo'] })
    const publicLook = (await getAuthorPets(['owner'])).get('owner')
    assert.deepEqual(publicLook, { breed: 'tuxedo', species: 'cat', level: 1, form: 'baby', outfit: 'dino', accessory: 'bow' })
    await assert.rejects(saveUserPet('other', suit), { status: 403 })
  }))

test('两个请求竞争最后 1 火花，只能解锁一件，删事件后已有商品仍可使用', () =>
  shop(1, async db => {
    await adopt('shiba', 0)
    const results = await Promise.allSettled(['bow', 'cap'].map(accessory => buy({ ...DEFAULT_PIXEL_PET, accessory }, 1)))
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
    assert.equal(results.find(result => result.status === 'rejected').reason.status, 409)
    await db.collection('industry_events').updateOne({ id: 'e0' }, { $set: { deletedAt: 'now' } })
    const { pet, wallet } = await getUserPet('owner')
    assert.deepEqual(wallet, { earned: 0, spent: 1, available: 0, owned: [pet.accessory], breeds: ['shiba'] })
    assert.deepEqual(await getPetWallet('owner'), wallet, '失效的首发不能计入可用余额')
    await saveUserPet('owner', DEFAULT_PIXEL_PET)
    await saveUserPet('owner', pet)
  }))

test('旧账号保留服务器原穿搭，换装后可再穿，新配饰只扣差额', () =>
  shop(1, async db => {
    await db.collection('user_pets').insertOne({ ...suit, userId: 'owner', updatedAt: 'yesterday' })
    const { wallet } = await getUserPet('owner')
    assert.deepEqual(wallet, { earned: 1, spent: 0, available: 1, owned: ['dino', 'bow'], breeds: ['shiba'] })
    await saveUserPet('owner', DEFAULT_PIXEL_PET)
    await saveUserPet('owner', suit)
    const next = await buy({ ...suit, accessory: 'scarf' }, 1)
    assert.deepEqual(next.wallet, { earned: 1, spent: 1, available: 0, owned: ['dino', 'bow', 'scarf'], breeds: ['shiba'] })
  }))
test('首只需主动确认，零 火花 可认领猫或狗，换品种不能再次免费或借保存造型绕过', () =>
  shop(0, async db => {
    const cat = { ...DEFAULT_PIXEL_PET, breed: 'blackCat' }
    await assert.rejects(saveUserPet('owner', cat), { status: 403 })
    await assert.rejects(buy(cat, 0), { status: 409 })
    assert.equal(await db.collection('user_pets').countDocuments(), 0)
    const result = await adopt('blackCat', 0)
    assert.equal(result.pet.species, 'cat')
    assert.deepEqual(result.wallet, { earned: 0, spent: 0, available: 0, owned: [], breeds: ['blackCat'] })
    await assert.rejects(saveUserPet('owner', { ...DEFAULT_PIXEL_PET, adoptions: [{ breed: 'shiba' }] }), { status: 403 })
    await assert.rejects(adopt('shiba', 0), { status: 409 })
    await assert.rejects(adopt('shiba', 2), { status: 409 })
    assert.equal((await getUserPet('owner')).pet.breed, 'blackCat')
  }))

test('同时认领不同首宠仅一次免费，多次认领同一只只扣一次，已拥有可来回切换', () =>
  shop(2, async db => {
    const results = await Promise.allSettled(['corgi', 'tuxedo'].map(id => adopt(id, 0)))
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
    const first = (await getUserPet('owner')).pet
    await Promise.all(Array.from({ length: 5 }, () => adopt('ragdoll', 2)))
    const row = await db.collection('user_pets').findOne({ userId: 'owner' })
    assert.deepEqual(row.adoptions.map(a => a.price), [0, 2])
    await saveUserPet('owner', first)
    const switched = await saveUserPet('owner', { ...first, breed: 'ragdoll' })
    assert.deepEqual(switched.wallet.breeds, [first.breed, 'ragdoll'])
    assert.equal(switched.wallet.spent, 2)
    assert.equal((await getAuthorPets(['owner'])).get('owner').breed, 'ragdoll')
  }))

test('小宠可首只免费认领，猫狗已购服饰与小宠通用，博客使用切换后的物种', () =>
  shop(3, async () => {
    const first = await adopt('lopRabbit', 0)
    assert.equal(first.pet.species, 'rabbit')
    const dressed = await buy({ ...DEFAULT_PIXEL_PET, accessory: 'scarf' }, 3, 2)
    assert.equal(dressed.pet.species, 'dog')
    const switched = await saveUserPet('owner', { ...dressed.pet, breed: 'lopRabbit' })
    assert.equal(switched.wallet.spent, 3)
    const publicLook = (await getAuthorPets(['owner'])).get('owner')
    assert.equal(publicLook.species, 'rabbit')
    assert.equal(publicLook.accessory, 'scarf')
  }))

test('服饰和认领共用余额，余额不足不部分扣款，额度竞争不能超支', () =>
  shop(2, async () => {
    await adopt('shiba', 0)
    await assert.rejects(buy({ ...suit, breed: 'golden' }, 6, 2), { status: 409 })
    assert.equal((await getUserPet('owner')).wallet.spent, 0)
    const competing = await Promise.allSettled([adopt('golden', 2), buy({ ...DEFAULT_PIXEL_PET, outfit: 'cape' }, 2)])
    assert.equal(competing.filter(r => r.status === 'fulfilled').length, 1)
    assert.equal((await getUserPet('owner')).wallet.available, 0)
  }))

// Current starling rules share the old transaction ledger.
test('首抽全账号一次、重复请求返回原卡、异步竞争不多扣，不能装备未获得的卡', () =>
  shop(7, async db => {
    const draw = { requestId: 'first-request-00001', expectedPrice: 1, revision: 0 }
    await assert.rejects(changeBeast('owner', { card: 'head-eclipse', revision: 0 }, false), { status: 403 })
    await assert.rejects(changeBeast('owner', { ...draw, expectedPrice: 0 }, true), { status: 409 })
    const results = await Promise.all(Array.from({ length: 5 }, () => changeBeast('owner', draw, true)))
    const first = results[0]
    const item = first.batch[0]
    assert.equal(item.id,first.sets[0].id)
    assert.ok(results.every(r => r.batch[0].id === item.id && r.available === 6 && r.revision === 1))
    for (const extra of [{ slot: 'back' }, { card: 'scene-eclipse' }, { variant: 1 }]) {
      await assert.rejects(changeBeast('owner', { ...draw, ...extra }, true), { status: 400 })
    }
    const equipped = await changeBeast('owner', { setId: item.id, revision: 1 }, false)
    assert.deepEqual(equipped.look, setLook(item))
    assert.equal(equipped.available, 6)
    const competing = await Promise.allSettled([1, 2].map(n =>
      changeBeast('owner', { ...draw, requestId: 'another-request-' + n, revision: 2, expectedPrice: 6 }, true)))
    assert.equal(competing.filter(r => r.status === 'fulfilled').length, 1)
    assert.equal((await getPetWallet('owner')).available, 0)
    const again = await changeBeast('owner', draw, true)
    assert.deepEqual(again.batch, first.batch)
    assert.equal(again.revision, 3)
    const doc = (await getAuthorPets(['owner'])).get('owner')
    assert.deepEqual(doc.beast, equipped.look)
    assert.ok(!('draws' in doc) && !('wallet' in doc))
    assert.equal((await db.collection('user_pets').findOne({ userId: 'owner' })).packs.length, 2)
    await assert.rejects(changeBeast('owner', { ...draw, requestId: 'third-request-0000', revision: 3, expectedPrice: 6 }, true), { status: 409 })
  }))

test('按整套概率抽取，任一部位 SSR 即出金，十连即使相同随机数也不会重复外观', () => {
  const counts={R:0,SR:0,SSR:0}
  for(let n=0;n<100;n++){
    const items=drawSets(10,max=>max===100?n:0,i=>String(i),'now')
    assert.equal(new Set(items.map(x=>JSON.stringify(x.parts))).size,10)
    for(const item of items){
      assert.ok(!('scene' in item.parts))
      assert.ok(!('name' in item), '套装以永久编号标识，不沿用头部名称')
      const ranks=Object.entries(item.parts).map(([slot,skin])=>CARDS.find(c=>c.id===slot+'-'+skin).tier)
      assert.ok(!ranks.includes('N'))
      assert.equal(item.tier,ranks.includes('SSR')?'SSR':ranks.includes('SR')?'SR':'R')
      counts[item.tier]++
    }
  }
  assert.deepEqual(counts,{R:850,SR:130,SSR:20})
  const basic={head:'cat',body:'sailor',back:'kiln',scene:'eclipse'}
  assert.equal(makeSet('1',basic,'now').tier,'R')
  for(const slot of ['head','body','back'])assert.equal(makeSet('1',{...basic,[slot]:'eclipse'},'now').tier,'SSR')
})

test('旧小喷友自动补齐免费背景，原穿搭和消费记录保留，换景不会改变部件', () =>
  shop(7, async db => {
    const old = { head: 'sprout', body: 'polar', back: 'polar', variants: { head: 2 } }
    await db.collection('user_pets').insertOne({ userId: 'owner', revision: 2, beast: old,
      draws: ['head-sprout', 'scene-eclipse'].map((card, i) => ({
        card, price: i ? 6 : 1, requestId: 'prior-request-000' + i, createdAt: 'yesterday',
      })) })
    const state = await getBeast('owner')
    assert.deepEqual(state.look, { ...STARTER, head: 'cat' })
    assert.equal(state.owned.length, 8)
    assert.equal(state.available, 0)
    await assert.rejects(changeBeast('owner', { card: 'scene-tide', revision: 2 }, false), { status: 403 })
    await changeBeast('owner', { card: 'scene-eclipse', revision: 2 }, false)
    const saved = await getBeast('owner')
    assert.deepEqual(saved.look, { ...STARTER, head:'cat', scene:'eclipse' })
    assert.equal(saved.available, 0)
  }))

test('首次点亮行业和里程碑永久按账号去重，重复关系、删除、换行业和并发读取不会重复发奖', () =>
  shop(0, async db => {
    for(const [id,industryId] of [['p1','design'], ['p2','design'], ['p3','pet'], ['p4','ai-agent']]) {
      await db.collection('connections').insertOne({userLow:'owner', userHigh:id})
      await db.collection('user_cards').insertOne({userId:id, industryId})
      await db.collection('users').insertOne({id})
    }
    const wallets = await Promise.all(Array.from({length:8}, () => getPetWallet('owner')))
    for(const wallet of wallets) assert.equal(wallet.available, 0)
    const progress = await starProgress('owner')
    assert.equal(progress.industries, 3)
    assert.equal(progress.milestones, 3)
    assert.equal(progress.pending.length,4)
    for(const t of progress.pending)await claimTask('owner',t.key)
    await db.collection('connections').deleteOne({userHigh:'p3'})
    assert.equal((await getPetWallet('owner')).available, 6)
    await db.collection('connections').insertOne({userLow:'owner',userHigh:'p3'})
    assert.equal((await getPetWallet('owner')).available, 6)
    assert.equal((await getPetWallet('other')).available, 1)
  }))

test('日常任务按北京时间跨日，同一日并行发文和评论各奖励一次，过滤自评、复制评论、自动与重复发文', () =>
  shop(0, async db => {
    const now = new Date('2026-08-01T15:59:58.000Z')
    const createdAt = now.toISOString()
    const post = {visibility:'public',type:'note',kind:'blog',body:'此处用文字讨论设计行业变化对作品表达的影响'.repeat(6),createdAt}
    const canonical={...post};delete canonical.kind
    await db.collection('posts').insertMany([
      {...post,id:'game',kind:'game',authorId:'owner'}, {...post,id:'find',kind:'find_people',authorId:'owner'},{...canonical,id:'private',visibility:'private',authorId:'owner'},
      {...canonical, id:'a', authorId:'x'}, {...post,id:'b',authorId:'y'}, {...post,id:'c',authorId:'owner',automation:{kind:'user_task'}},
      {...post, id:'d', authorId:'owner',repostOf:'a'}, {...post, id:'e',authorId:'owner',similarity:{score:.94}},
      {...post, id:'f',authorId:'owner',deletedAt:createdAt}, {...post,id:'g',authorId:'owner',body:'例'.repeat(100)},
    ])
    const reply = {authorId:'owner',createdAt,body:'关于设计这个角度我觉得使用不同的配色方案值得尝试。'}
    await db.collection('post_comments').insertMany([
      {...reply,postId:'a'}, {...reply,postId:'b'}, {...reply,postId:'c',body:'本人支持不同的想法和行动，希望大家提一些建议。'},
    ])
    let p = await starProgress('owner', now)
    assert.equal(p.daily, 0)
    assert.equal(p.comments, 1)
    await db.collection('post_comments').insertOne({...reply,postId:'b',body:'这个话题很有意思，尤其是对自主设计的思考给我启发。'})
    const results = await Promise.all(Array.from({length:6}, () => starProgress('owner', now)))
    assert.ok(results.every(r => r.today === 'comment' && r.daily === 6))
    await db.collection('posts').insertOne({...canonical,id:'h',authorId:'owner'})
    p = await starProgress('owner',now)
    assert.equal(p.today,'comment')
    assert.deepEqual(p.grants,{comment:6,post:6})
    const trace=fly(await startRun('owner',new Date(+now-91000)))
    await Promise.all(Array.from({length:5},()=>finishRun('owner',trace,now)))
    assert.equal((await starProgress('owner',now)).daily,14)
    await db.collection('posts').deleteOne({id:'h'})
    assert.equal((await starProgress('owner',now)).daily,14)
    const next = new Date('2026-08-01T16:00:00.000Z')
    assert.equal((await starProgress('owner',next)).today,null)
    await db.collection('posts').insertOne({...post,id:'i',authorId:'owner',createdAt:next.toISOString()})
    p=await starProgress('owner',next)
    assert.equal(p.today,'post')
    assert.equal(p.daily,20)
  }))

test('老用户首次查看图鉴时结算火花，解除好友后图鉴更新且累计进度保留', () =>
  shop(0, async db => {
    await db.collection('connections').insertOne({ userLow: 'owner', userHigh: 'peer' })
    await db.collection('users').insertOne({ id: 'peer' })
    await db.collection('user_cards').insertOne({ userId: 'peer', industryId: 'design' })
    const atlas = await rewardedAtlas('owner')
    assert.deepEqual(atlas.unlocked, ['design'])
    assert.equal(atlas.lifetime, 1)
    await db.collection('connections').deleteOne({ userHigh: 'peer' })
    const after = await rewardedAtlas('owner', true)
    assert.deepEqual(after.unlocked, [])
    assert.equal(after.lifetime, 1)
    assert.equal((await getPetWallet('owner')).available, 0)
    await claimTask('owner','career_design')
    assert.equal((await getPetWallet('owner')).available, 1)
  }))

test('每张独立卡均有唯一编号、名字与造型，背包按 SSR、SR、R、N 排列', () => {
  assert.equal(EXHIBIT.length, 36)
  assert.equal(themeLooks.length,28)
  for(const look of themeLooks){
    assert.ok(THEMES[look.head])
    const [,,width,height]=artBounds(look,'back')
    assert.ok(width>=24 && height>=36,look.back+' 必须画出完整的喷射器主体和喷口')
    for(const slot of SLOTS)assert.ok(partName(look,slot))
  }
  assert.equal(new Set(EXHIBIT.map(look => partName(look, 'head'))).size, 36)
  assert.equal(new Set(CARDS.map(c => c.id)).size, 208)
  assert.equal(new Set(CARDS.map(c => c.name)).size, 208)
  const ranks = INVENTORY.map(c => ['SSR', 'SR', 'R', 'N'].indexOf(c.tier))
  assert.deepEqual(ranks, [...ranks].sort((a,b) => a-b))
  for (const look of EXHIBIT) for (const slot of SLOTS) assert.ok(partName(look, slot))
  const seen = new Set()
  for (const card of CARDS) {
    const look = wear(STARTER, card)
    assert.equal(partName(look, card.slot), card.name)
    if (card.slot === 'scene') continue
    const [x, y, w, h] = artBounds(look, card.slot)
    assert.ok(w > 0 && h > 0 && x >= 0 && y >= 0)
    const paths = layers(look, card.slot).flatMap(layer => layer.runs)
    assert.ok(paths.length > 2)
    const drawing = JSON.stringify(paths)
    assert.doesNotMatch(drawing,/undefined|NaN/)
    assert.ok(!seen.has(drawing),card.id)
    seen.add(drawing)
  }
})

test('每款喷射器均有独立喷口与动态尾迹，形状随时间和推力变化', () => {
  const signatures = new Set()
  const jets = CARDS.filter(c => c.slot === 'back')
  assert.equal(jets.length, 64)
  for (const {skin} of jets) {
    assert.ok(JETS[skin].ports.length)
    const seq = Array.from({length: 16}, (_, i) => jetPaths(skin, i).join(''))
    assert.ok(new Set(seq).size>1, skin)
    assert.notEqual(seq[0], jetPaths(skin, 0, 1, .56).join(''))
    assert.doesNotMatch(seq.join(''),/undefined|NaN/)
    signatures.add(seq.join(''))
  }
  assert.equal(signatures.size, jets.length)
})

test('飞行覆盖整张卡片，每轮覆盖八种动作，起落连续且轨迹不越界', () => {
  const next = flightDeck()
  for (let round=0;round<10;round++) assert.equal(new Set(maneuvers.map(next)).size,8)
  for (const from of [{x:0,y:1},{x:.98,y:.25},{x:.3,y:.4}]) {
    const to={x:1-from.x,y:1-from.y}
    for (const motion of maneuvers) {
      const start=flightPoint(from,to,motion,0), end=flightPoint(from,to,motion,1)
      assert.ok(Math.hypot(start.x-from.x,start.y-from.y) < 1e-9)
      assert.ok(Math.hypot(end.x-to.x,end.y-to.y) < 1e-9)
      let prev = start
      for (let i=1;i<=240;i++){
        const p=flightPoint(from,to,motion,i/240)
        assert.ok(p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1)
        assert.ok(Math.hypot(p.x-prev.x,p.y-prev.y)<.09)
        prev = p
      }
    }
  }
})

test('头盔逐行对齐 28 格，所有非透明像素都引用有效颜色', () => {
  const symbols = 'KWsrdabcvefghi'
  assert.equal(INLAYS.length, 15)
  assert.equal(CARDS.filter(c => c.slot === 'head').length, 64)
  for (const { rows, palette } of INLAYS) {
    const colors = palette.split(' ')
    assert.ok(colors.every(color => /^[a-f0-9]{6}$/i.test(color)))
    for (const row of rows.split('\n')) {
      assert.equal(row.length, 28)
      for (const pixel of row) assert.ok(pixel === '.' || symbols.slice(0, colors.length).includes(pixel))
    }
  }
})

test('旧款式拆分保留原权益，新卡只有单件，不能越权或通过旧参数换款', () =>
  shop(7, async db => {
    const draws = [
      {card:'head-sprout', single:true, price:6, requestId:'new-claim-0000001'},
      {card:'back-eclipse', price:1, requestId:'old-claim-0000001'},
    ]
    const old = { ...STARTER, back:'eclipse', variants:{back:2} }
    assert.equal(restoreLook(old).back, 'sunwing')
    await db.collection('user_pets').insertOne({userId:'owner',revision:2,beast:old,draws})
    const state=await getBeast('owner')
    assert.deepEqual(state.owned,ownedCards(draws))
    assert.deepEqual(state.owned.slice(4), ['head-sprout','back-eclipse','back-orbit','back-sunwing'])
    assert.equal(state.available,0)
    for (const variant of [0,1,2,99,null,'1']) {
      await assert.rejects(changeBeast('owner',{revision:2,card:'head-sprout',variant},false),{status:400})
    }
    for (const card of ['head-frog','head-cat','back-prism']) {
      await assert.rejects(changeBeast('owner',{revision:2,card},false),{status:403})
    }
    const saved = await changeBeast('owner',{card:'back-orbit',revision:2},false)
    assert.equal(saved.look.back,'orbit')
    assert.deepEqual(saved.owned,state.owned)
    assert.deepEqual((await getAuthorPets(['owner'])).get('owner').beast,saved.look)
    assert.equal((await getPetWallet('owner')).spent,7)
  }))

// Generate inputs against the actual course instead of setting a client score.
function steer(s,chaseExit=false){
  const g=s.gates[s.next],dx=g.x-s.scroll-PILOT_X
  const time=dx/speed(s.tick,s.track)
  const exit=chaseExit && s.hunt?.exitY && s.meters>=s.hunt.exit-12 && s.meters<=s.hunt.exit+EXIT_SPAN ? exitCenter(s.hunt,s.tick) : null
  let aim=exit ?? g.y
  if(g.kind==='rocket'&&dx<=MISSILE_LOCK) aim=g.lock<120?185:62
  if(!s.mounted && g.kind==='rocket' && dx<=MISSILE_LOCK && dx>=-10)
    return g.lock>155 || (g.lock>70 && s.vy<=0 && s.y<FLOOR)
  if(!s.mounted)return s.y+s.vy*.185>aim
  // Reserve the warp until the missile has locked. Keep a diving dragon
  // moving away from the lock instead of reversing into the projectile.
  if(g.kind==='rocket' && s.model==='blink')
    return dx<=MISSILE_LOCK && dx>0 && !s.pressed && Math.abs(s.y-g.lock)<38 && Math.abs(blinkTarget(s.tick+1)-g.lock)>42
  if(g.kind==='rocket' && s.model==='drake' && dx<=MISSILE_LOCK)
    return g.lock<85 || (g.lock<165 && (s.vy>0 || s.y===FLOOR))
  if(g.kind==='rocket' && s.model==='gravity' && dx<=MISSILE_LOCK && dx>-10)
    return !s.pressed && s.flipped!==(g.lock>119)
  if(g.kind==='rocket' && s.model==='ray' && dx<=MISSILE_LOCK && dx>-10)
    return !s.pressed && g.lock>60 && s.vy>-60
  if(s.model==='mech')return s.pressed&&s.tick-s.stroke<55||s.y===FLOOR&&time<.91&&time>0&&aim<144
  if(s.model==='gravity')return !s.pressed&&(s.flipped?s.y<aim-8:s.y>aim+8)
  if(s.model==='blink')return Math.abs(s.y-aim)>24&&Math.abs(blinkTarget(s.tick+1)-aim)<16 && !s.pressed
  if(s.model==='drake')return s.y+s.vy*.15<aim
  if(s.model==='ray')return s.y>aim+13&&s.vy>0 &&!s.pressed
  if(s.vy<0&&s.pressed)return true
  if(s.jumps===0&&time<.79&&time>0&&aim<144)return !s.pressed
  if(s.jumps===1&&s.vy>0&&time<.5&&time>0&&s.y>aim+5)return !s.pressed
  return false
}
const unitsOf = amount => Math.round(amount*10000)
const net = gross => (unitsOf(gross)-Math.floor(unitsOf(gross)/20))/10000

function fly({id,seed,ride}, steerUntil) {
  const s = newRun(seed,rideById(ride)?.model)
  const edges = []
  let held = false
  while (!s.ended) {
    const desired = (steerUntil == null ? s.meters < GOAL : s.tick < steerUntil) && steer(s)
    if (desired !== held) edges.push(s.tick)
    held = desired
    advance(s, held)
  }
  return {id, edges, ticks:s.tick}
}

test('小喷友快跑 · 固定步长可回放，完整赛道可通过，护盾只抵消一次碰撞', () => {
  for (const seed of [4, 7, 11]) {
    const ticket = {seed, id:'test'}
    const all = fly(ticket, MAX_SEGMENT)
    assert.ok(all.ticks > MAX_SEGMENT)
    assert.equal(replay(seed,all),null,'单次校验限制独立于无尽模式')
    const saved=replaySegment(newRun(seed),{ticks:MAX_SEGMENT,edges:all.edges.filter(t=>t<MAX_SEGMENT)})
    assert.equal(saved.meters,Math.floor(saved.scroll/METRE));assert.ok(saved.meters>900 && !saved.ended)
    assert.ok(replaySegment(saved,{...all,from:MAX_SEGMENT,edges:all.edges.filter(t=>t>=MAX_SEGMENT)}).crashed)
    assert.ok(replay(seed,fly(ticket,0)) < GOAL)
    assert.ok(replay(seed,fly(ticket)) >= GOAL)
    assert.equal(replay(seed,{...all, ticks:MAX_SEGMENT-1}), null)
    assert.equal(replay(seed,{...all, edges:[1,1]}), null)
    assert.equal(replay(seed,{...all, edges:[-1]}), null)
    assert.equal(replay(seed,{...all, edges:[0.5]}), null)
  }
  const s = newRun(1)
  s.shield = true
  while (!s.ended) advance(s,false)
  assert.ok(s.gates[0].broken)
  assert.equal(s.shield,false)
  assert.equal(s.next,1)
})

test('跑酷结算 · 伪造里程、短局、过快、过期、换号和旧局无法领奖', () =>
  shop(0, async () => {
    const ticket = await lobbyTicket('owner')
    const trace = fly(ticket)
    const later = new Date(Date.now()+30000)
    assert.equal((await gameLogs()).total, 0, '预取票据不记录开局')
    await logLaunch('other',ticket.id,0)
    await assert.rejects(logLaunch('owner',ticket.id,99), {status:400})
    assert.equal((await gameLogs()).total, 0)
    await logLaunch('owner',ticket.id,1)
    await logLaunch('owner',ticket.id,0)
    assert.equal((await gameLogs()).rows[0].track,1,'重复起飞不修改记录')
    await assert.rejects(finishRun('owner',trace),{status:400})
    await assert.rejects(finishRun('other',trace,later),{status:409})
    await assert.rejects(finishRun('owner',trace,new Date(Date.now()+601000)),{status:410})
    await assert.rejects(finishRun('owner',{...trace,ticks:1,meters:900,edges:[]},later),{status:400})
    const pending = await gameLogs({status:'pending'},later)
    assert.equal(pending.total,1)
    assert.equal(pending.rows[0].state,'launched')
    assert.equal(pending.rows[0].meters,undefined)
    const next = await startRun('owner')
    await assert.rejects(finishRun('owner',trace,later),{status:409})
    const short = await finishRun('owner',{...fly(next,0),meters:999,won:true},later)
    const logged = await gameLogs({status:'crash'},later)
    assert.equal(logged.total,1)
    assert.equal(logged.rows[0].meters,short.meters)
    assert.equal(logged.rows[0].draw,'locked')
    assert.deepEqual(short.odds,[])
    await assert.rejects(claimRun('owner',next.id,later),{status:409})
    assert.ok(short.meters < GOAL)
    assert.equal((await getPetWallet('owner')).available,short.sparks)
  }))

test('老虎机按里程给出五档绝对概率，余量落空，遍历全部票号与展示一致',()=>{
  assert.deepEqual(runOdds(99),runOdds(100))
  assert.deepEqual(runOdds(100),[3000,1200,600,300,200])
  assert.deepEqual(runOdds(900),[3800,2000,1200,700,500])
  assert.deepEqual(runOdds(50000),runOdds(900))
  for(const meters of [100,101,270,685,900]){
    const odds=runOdds(meters)
    const misses=LOT_SIZE-odds.reduce((a,b)=>a+b,0)
    assert.ok(misses>0)
    const counts=[0,0,0,0,0,0]
    for(let roll=0;roll<LOT_SIZE;roll++)counts[runPrize(odds,roll)]++
    assert.deepEqual(counts,[misses,...odds])
    assert.throws(()=>runPrize(odds,LOT_SIZE),RangeError)
  }
})

test('跑酷小数收益合并整枚抽奖和首发奖励后，累计收入和余额保持四位精度', () =>
  shop(5, async db => {
    const now = new Date('2026-08-02T11:08:00Z')
    await db.collection('star_progress').insertOne({
      _id: 'owner',
      runUnits: 13664,
      runDays: { '2026-08-01': 0, '2026-08-02': 5 },
    })
    const progress = await starProgress('owner', now)
    assert.equal(progress.runTotal, 6.3664)
    assert.equal(progress.runToday, 5)
    const wallet = await getPetWallet('owner')
    assert.equal(wallet.earned, 11.3664)
    assert.equal(wallet.available, 11.3664)
  }))

test('老虎机资格由回放决定，拾取后不足 100 米也能摇，未拾取和伪造资格无效',()=>shop(0,async db=>{
  const now = new Date('2026-08-02T02:00:00Z')
  const later = new Date(+now+90000)
  const start = async seed => {
    const t = await startRun('owner',now)
    await db.collection('star_progress').updateOne({_id:'owner'},{$set:{'run.seed':seed}})
    return {...t,seed}
  }
  const no = await start(3)
  const missed = await finishRun('owner',{...fly(no),slot:true,slotAt:5,odds:[10000]},later)
  assert.ok(missed.meters>=GOAL)
  assert.equal(missed.slot,false)
  assert.deepEqual(missed.odds,[])
  await assert.rejects(claimRun('owner',no.id,later),{status:409})
  const t = await start(7)
  const trace = fly(t)
  const early = {id:t.id,exit:true,ticks:440,edges:trace.edges.filter(n=>n<440)}
  const got = await finishRun('owner',early,later)
  assert.ok(got.slot && got.meters<GOAL && !got.dailyFlight)
  assert.deepEqual(got.odds,runOdds(100))
  assert.equal((await claimRun('owner',t.id,later,()=>0)).award,1)
  const next = await start(7)
  const saved = await finishRun('owner',{id:next.id,ticks:600,edges:trace.edges.filter(n=>n<600)},later,true)
  assert.equal(saved.slot,true)
  await assert.rejects(claimRun('owner',next.id,later),{status:409})
  const result = await finishRun('owner',{id:next.id,from:600,ticks:600,edges:[],exit:true},later)
  assert.equal(result.slot,true)
  assert.equal(result.sparks,saved.sparks)
  assert.equal((await claimRun('owner',next.id,later,()=>0)).award,1)
  const history=await sparkHistory('owner',await starProgress('owner',later),[])
  assert.deepEqual(history.filter(r=>r.title==='跑酷抽奖').map(r=>r.amount),[1,1])
  assert.equal((await starProgress('owner',later)).runToday,2)
}))

test('跑酷奖励 · 每局一次，放弃和未中奖不影响下一局，同日连中可累加，重试不重抽', () =>
  shop(0, async db => {
    const start = new Date('2026-08-01T15:58:00Z')
    const end = new Date('2026-08-01T15:59:31Z')
    const launch = async (time=start) => {
      const t=await startRun('owner',time)
      await db.collection('star_progress').updateOne({_id:'owner'},{$set:{'run.seed':7}})
      return fly({...t,seed:7})
    }
    const abandoned = await launch()
    await assert.rejects(claimRun('owner',abandoned.id,end),{status:409})
    const first = await finishRun('owner',abandoned,end)
    assert.equal(first.claimed,false)
    assert.deepEqual(first.odds,runOdds(first.meters))
    assert.equal((await starProgress('owner',end)).runToday,null)
    const trace = await launch()
    await assert.rejects(claimRun('owner',abandoned.id,end),{status:409})
    const second=await finishRun('owner',trace,end)
    await assert.rejects(claimRun('other',trace.id,end),{status:409})
    const miss=await claimRun('owner',trace.id,end,()=>LOT_SIZE-1)
    assert.equal(miss.award,0)
    assert.deepEqual(await claimRun('owner',trace.id,end,()=>0),miss)
    const misses = await gameLogs({status:'miss'},end)
    assert.equal(misses.total,1)
    assert.equal(misses.rows[0].award,0)
    assert.equal(misses.rows[0].id,trace.id)
    assert.equal((await starProgress('owner',end)).runToday,0)
    const again = await launch()
    const third=await finishRun('owner',again,end)
    assert.equal(third.claimed,false)
    assert.equal((await claimRun('owner',again.id,end,()=>0)).award,1)
    await db.collection('star_progress').updateOne({_id:'owner'},{$set:{'days.2026-08-01':'post'}})
    assert.equal((await starProgress('owner',end)).weekly.amount,1)
    const before=Number((first.sparks+second.sparks+third.sparks+1).toFixed(4))
    assert.equal((await getPetWallet('owner')).available,Number((before+1).toFixed(4)),'历史日常保留，周奖与任务待领取')
    const newDay = new Date('2026-08-01T16:00:01Z')
    assert.equal((await starProgress('owner',newDay)).runToday,null)
    const next=await launch(newDay)
    const later=new Date(+newDay+91000)
    const quote=await finishRun('owner',next,later)
    const batch=await Promise.all(Array.from({length:8},()=>claimRun('owner',next.id,later,()=>quote.odds.slice(0,4).reduce((sum,v)=>sum+v,0))))
    assert.equal(batch[0].award,5)
    const won = await gameLogs({status:'won',q:next.id},later)
    assert.equal(won.total,1)
    assert.equal(won.paid,Number((5+quote.sparks).toFixed(4)))
    assert.equal(won.rows[0].drawnAt,later.toISOString())
    for(const r of batch)assert.deepEqual(r,batch[0])
    const total=Number((before+quote.sparks+5).toFixed(4))
    assert.equal((await getBeast('owner')).available,Number((total+1).toFixed(4)))
    assert.equal((await starProgress('owner',later)).runTotal,total)
    const drawn = await changeBeast('owner',{revision:0,expectedPrice:1,requestId:'ad'.repeat(16)},true)
    assert.equal(drawn.available,total)
  }))

test('十连 · 首次 55 后续 60，重复提交原样返还，不超扣、不重复，可从中任选装备', () =>
  shop(115, async db => {
    const request={requestId:'ten-draw-request-01',expectedPrice:55,count:10,revision:0}
    for(const count of [0,2,100,'10',null]) await assert.rejects(changeBeast('owner',{...request,count},true),{status:400})
    await assert.rejects(changeBeast('owner',{...request,expectedPrice:1},true),{status:409})
    const rows=await Promise.all(Array.from({length:5},()=>changeBeast('owner',request,true)))
    for (const row of rows)assert.deepEqual(row,rows[0])
    const row=rows[0]
    assert.equal(row.available,60)
    assert.equal(row.sets.length,10)
    assert.equal(new Set(row.batch.map(x=>x.id)).size,10)
    assert.equal(row.revision,1)
    assert.equal((await db.collection('user_pets').findOne({userId:'owner'})).packs[0].items.length,10)
    const next=await changeBeast('owner',{...request,revision:1,expectedPrice:60,requestId:'ten-draw-request-02'},true)
    assert.equal(next.available,0)
    assert.equal(next.sets.length,20)
    assert.equal(new Set(next.sets.map(x=>x.id)).size,20)
    const chosen=next.batch[8]
    const after=await changeBeast('owner',{revision:2,setId:chosen.id},false)
    assert.deepEqual(after.look,setLook(chosen))
    assert.deepEqual((await changeBeast('owner',request,true)).batch,row.batch)
  }))

test('十连 · 余额不足时整单不扣，旧卡册不限制新套装', () =>
  shop(54, async db => {
    const request={requestId:'ten-draw-request-03',expectedPrice:55,count:10,revision:0}
    await assert.rejects(changeBeast('owner',request,true),{status:409})
    assert.equal((await getBeast('owner')).available,54)
    await db.collection('industry_events').insertMany(Array.from({length:10},(_,i)=>({id:'more'+i,starOwnerId:'owner'})))
    await db.collection('user_pets').insertOne({userId:'owner',draws:CARDS.filter(c=>c.tier!=='N').slice(9).map(c=>({card:c.id,price:0,single:true}))})
    const state=await changeBeast('owner',{...request,expectedPrice:60},true)
    assert.equal(state.available,4)
    assert.equal(state.sets.length,10)
    assert.equal(state.owned.length,199)
  }))

test('周一更新固定活跃奖，历史额度不变，同时达标只记一次',()=>shop(0,async db=>{
  const now=new Date('2026-08-02T16:00:00Z')
  await db.collection('star_progress').insertOne({_id:'owner',weeks:{'2026-07-27':{amount:5,streak:4}}})
  const before=await starProgress('owner',now,150)
  assert.deepEqual(before.weekly,{amount:1,total:5,earned:false})
  await db.collection('posts').insertOne({id:'w1',visibility:'public',type:'note',kind:'blog',authorId:'owner',createdAt:now.toISOString(),body:'这是周任务测试用的公开原创文章，有真实互动与不同内容。'.repeat(5)})
  const values=await Promise.all(Array.from({length:6},()=>starProgress('owner',now,150)))
  for(const p of values){
    assert.deepEqual(p.weekly,{amount:1,total:6,earned:true})
    assert.equal(p.pending.filter(t=>t.kind==='week').length,1)
  }
  assert.equal((await getPetWallet('owner')).available,5)
  await claimTask('owner','week_2026-08-03')
  assert.equal((await getPetWallet('owner')).available,6)
  assert.equal((await starProgress('owner',new Date(+now+7*86400000))).weekly.earned,false)
}))

test('利息可跨日积累，变更利率只影响后续，余额封顶，CAS 拒绝重复领取和时钟回退',()=>shop(0,async ()=>{
  const at=h=>new Date(Date.parse('2026-08-02T15:00:00Z')+3600000*h)
  const view=async(h,n)=>(await starProgress('owner',at(h),n)).interest
  const first=await view(0,0)
  assert.equal(first.amount,0)
  await assert.rejects(claimInterest('owner',first.version,at(-1)),{status:409})
  const mid=await view(12,50)
  assert.equal(mid.amount,.5)
  assert.equal(mid.perDay,1.5)
  await assert.rejects(claimInterest('owner',first.version,at(12)),{status:409})
  assert.equal((await view(24,50)).amount,1.25)
  const res=await Promise.allSettled(Array.from({length:8},()=>claimInterest('owner',mid.version,at(24))))
  assert.deepEqual(res.filter(r=>r.status==='fulfilled').map(r=>r.value.amount),[1.25])
  const full=await view(1000,900)
  assert.equal(full.amount,2)
  assert.equal(full.perDay,2)
  assert.equal((await claimInterest('owner',full.version,at(1001))).amount,2)
  assert.equal((await view(1001,900)).amount,0)
  const p=await starProgress('owner',at(1002),900)
  assert.equal(p.interest.amount,.0833)
  assert.equal(p.interestTotal,3.25)
  assert.equal((await getPetWallet('owner')).available,3.25)
  assert.equal((await sparkHistory('owner',p,[])).reduce((sum,x)=>sum+x.amount,0),3.25)
}))

test('邀请去重与累计成就，达标后手动领取，领取后不再发',()=>shop(0,async db=>{
  const missions=Object.fromEntries([1,2,3].map(d=>['2026-01-0'+d,{post:6,comment:6}]))
  await db.collection('star_progress').insertOne({_id:'owner',missions,runBest:1000})
  await Promise.all(['owner','a','a','b','c','b'].map(id=>awardInvite('owner',id)))
  const p=await starProgress('owner')
  assert.deepEqual(p.achievements,{best:1000,posts:3,comments:3,invites:3})
  assert.equal(p.achievementTotal,13)
  assert.equal(p.pending.filter(r=>r.kind==='achievement').length,6)
  assert.equal((await getPetWallet('owner')).available,36)
  for(const r of p.pending) await claimTask('owner',r.key)
  await awardInvite('owner','a')
  assert.equal((await starProgress('owner')).pending.length,0)
  assert.equal((await getPetWallet('owner')).available,49)
}))

test('同一兑换码并发只允许一个用户获得两种奖励，过期、假码、越界金额无效',()=>shop(0,async db=>{
  const input={sparks:14,influence:37,count:3,days:1}
  for(const bad of [{sparks:-1},{influence:1.5},{days:0},{count:101},{sparks:0,influence:0}])
    await assert.rejects(issueCodes(db,{...input,...bad}),{status:400})
  const batch=await issueCodes(db,input)
  assert.equal(new Set(batch.codes).size,3)
  const [a,b,c]=batch.codes
  const race=await Promise.allSettled(['one','two','one','two'].map(id=>redeemCode(db,id,a.toLowerCase())))
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1)
  const user=race[0].status==='fulfilled'||race[2].status==='fulfilled'?'one':'two'
  const loser=user==='one'?'two':'one'
  await redeemCode(db,user,b.replaceAll('-',''))
  await assert.rejects(redeemCode(db,user,'bad'),{status:400})
  await assert.rejects(redeemCode(db,user,c,new Date(batch.expiresAt)),{status:409})
  assert.equal((await authoritiesByUser(db,[user])).get(user),74)
  assert.equal((await getPetWallet(user)).available,28)
  assert.equal((await getPetWallet(loser)).available,0)
  assert.deepEqual((await sparkHistory(user,await starProgress(user),[])).map(r=>r.amount),[14,14])
  assert.ok((await recentCodes(db)).every(x=>!x._id&&!x.code))
}))

test('组局只分析有效直接人脉，模型看不到姓名、地址、简介，模型越界或异常则按规则搭配',()=>shop(0,async db=>{
  assert.equal((await gatherings('owner',async()=>{throw Error()})).total,0)
  for(const id of ['peer1','peer2','blocked','synthetic','gone','second']){
    await db.collection('connections').insertOne({userLow:id==='second'?'peer1':'owner',userHigh:id})
    await db.collection('users').insertOne({id,...(id==='gone'?{deactivatedAt:'x'}:{})})
    await db.collection('user_cards').insertOne({userId:id,displayName:'名字'+id,location:'秘密城市',bio:'隐私内容',industryId:id==='peer1'?'design':'ai-agent',...(id==='synthetic'?{syntheticSearchFingerprint:'x'}:{})})
  }
  await db.collection('user_blocks').insertOne({blockerId:'blocked',blockedId:'owner'})
  let prompt
  const group={kind:'饭局',title:'新产品试吃会',why:'结合两个职业',topic:'先做什么？',members:[{index:0,role:'开场'},{index:1,role:'提问'}]}
  const result=await gatherings('owner',async(_,body)=>{prompt=body;return {groups:[group]}})
  assert.doesNotMatch(prompt,/名字|秘密城市|隐私内容|peer|owner/)
  assert.equal(result.source,'ai')
  assert.equal(result.total,2)
  assert.deepEqual(result.groups[0].members.map(r=>r.id).sort(),['peer1','peer2'])
  for(const fake of [async()=>null,async()=>{throw Error()},async()=>({groups:[{...group,members:[group.members[0],{index:5,role:'x'}]}]})]){
    const fallback=await gatherings('owner',fake)
    assert.equal(fallback.source,'rules')
    assert.equal(fallback.groups.length,2)
  }
}))

test('64 款引擎音序、节奏与去色后的动态轨迹各自独立',()=>{
  const sounds=new Set(), trails=new Set()
  for(const [id,e] of Object.entries(ENGINES)){
    sounds.add(JSON.stringify([e.wave,e.hz,e.beat,e.notes]))
    const rects=[]
    for(const t of [0,8,16,31,58])wake(id,t,1,(x,y,w,h)=>rects.push([x,y,w,h].map(Math.round)))
    assert.ok(rects.length>0)
    trails.add(JSON.stringify(rects))
  }
  assert.equal(sounds.size,64)
  assert.equal(trails.size,64)
})

test('新手奖励只发一次，外部任务复制重试不重复、不参与调度，也不挤占内置额度',()=>shop(0,async db=>{
  const {normalizeDraft,createTask,listTasks,hasUserTask,deleteTask,updateTask,listEnabledTasks,isDue,getTask} = automation
  const input = {agent:'CHATGPT',prompt:'介绍本周值得关注的设计趋势和启发',frequency:'once',enabled:true,time:'12:05'}
  for(const agent of ['toString','__proto__','unknown',1]) assert.throws(()=>normalizeDraft({...input,agent}),{status:400})
  assert.throws(()=>normalizeDraft({...input,prompt:'Authorization: Bearer secret'}),{status:400})
  await db.collection('user_cards').insertOne({userId:'owner',displayName:'王',bio:'设计师'})
  assert.equal((await getPetWallet('owner')).available,0)
  await db.collection('user_cards').updateOne({userId:'owner'},{$set:{country:'中国'}})
  assert.equal((await getPetWallet('owner')).available,0)
  await claimTask('owner','profile')
  const tasks=await Promise.all(Array.from({length:8},()=>createTask('owner',normalizeDraft(input))))
  assert.equal(new Set(tasks.map(t=>t.id)).size,1)
  assert.equal((await db.collection('star_progress').findOne({_id:'owner'})).intro.automation,6)
  assert.equal(await hasUserTask('owner'),true)
  assert.equal((await listTasks('owner')).length,1)
  assert.equal((await listTasks('other')).length,0)
  const task=await getTask(tasks[0].id)
  assert.equal(task.kind,'external')
  assert.equal(task.enabled,false)
  assert.equal(task.frequency,'once')
  assert.equal(tasks[0].nextRunAt,null)
  assert.equal(isDue({...task,enabled:true}),false)
  await assert.rejects(updateTask('owner',task.id,{enabled:true},task),{status:403})
  await assert.rejects(deleteTask('other',task.id),{status:404})
  assert.equal((await getPetWallet('owner')).available,1)
  await claimTask('owner','automation')
  const wallets=await Promise.all(Array.from({length:6},()=>getPetWallet('owner')))
  assert.ok(wallets.every(w=>w.available===7))
  await deleteTask('owner',task.id)
  assert.equal(await hasUserTask('owner'),false)
  await db.collection('user_cards').deleteOne({userId:'owner'})
  assert.equal((await getPetWallet('owner')).available,7)
  await createTask('owner',normalizeDraft({...input,frequency:'weekly',weekday:3}))
  for(let i=0;i<3;i++)await createTask('owner',normalizeDraft({prompt:input.prompt}))
  assert.equal((await listEnabledTasks()).length,3)
  assert.equal((await listTasks('owner')).length,4)
  assert.equal((await getPetWallet('owner')).available,7)
}))

test('所有头部共用相同像素外壳，内部花纹各自独立',()=>{
  const shape=new Set(), designs=new Set()
  for(const c of CARDS.filter(c=>c.slot==='head')){
    const [{runs}]=layers(wear(STARTER,c),'head')
    const outline=Array.from({length:30},()=>new Set())
    for(const {d} of runs) for(const [,x,y,w] of d.matchAll(/M(\d+) (\d+)h(\d+)v1/g)){
      for(let i=0;i<Number(w);i++) outline[y].add(Number(x)+i)
    }
    shape.add(outline.map(r=>[...r].sort((a,b)=>a-b).join(',')).join('|'))
    designs.add(JSON.stringify(runs))
  }
  assert.equal(shape.size,1)
  assert.equal(designs.size,64)
})

const drawOne={requestId:'jet-set-mint-000001',expectedPrice:1,revision:0}
const offerFor=(item,revision=0)=>({action:'buy',revision,setId:item.id,listingId:item.listing.id,expectedPrice:item.listing.price})
async function marketTest(db){
  await db.collection('user_pets').createIndex({'sets.id':1},{unique:true,partialFilterExpression:{'sets.id':{$type:'string'}}})
  await db.collection('industry_events').insertMany(Array.from({length:20},(_,i)=>({starOwnerId:i<10?'a':'b'})))
}
test('固定套装、独立背景和市场流转，重复购买和重放开包都不会复制藏品',()=>shop(50,async db=>{
  await marketTest(db)
  const scene=await changeBeast('owner',{scene:'scene-eclipse',revision:0,expectedPrice:SCENE_PRICES.SSR},false)
  assert.equal(scene.firstDraw,true)
  const request={...drawOne,revision:1}
  const minted=await changeBeast('owner',request,true)
  const setId=minted.sets[0].id
  const wearing=await changeBeast('owner',{setId,revision:2},false)
  assert.deepEqual(wearing.look,setLook(minted.sets[0],'eclipse'))
  await assert.rejects(changeBeast('owner',{card:'head-polar',revision:3},false),{status:409})
  await assert.rejects(changeBeast('a',{setId,revision:0},false),{status:403})
  const list={action:'list',expectedPrice:8,setId,revision:3}
  for(const expectedPrice of [0,-5,1.1,10000,'6'])await assert.rejects(changeMarket('owner',{...list,expectedPrice}),{status:400})
  await assert.rejects(changeMarket('a',{...list,revision:0}),{status:403})
  const posted=await changeMarket('owner',list)
  assert.deepEqual(posted.look,{...STARTER,scene:'eclipse'})
  assert.deepEqual((await getAuthorPets(['owner'])).get('owner').beast,posted.look)
  await assert.rejects(changeBeast('owner',{setId,revision:4},false),{status:409})
  const page=await marketPage('a',0,'')
  assert.equal(page.total,1)
  assert.equal(page.items[0].mine,false)
  assert.ok(!('name' in page.items[0]))
  assert.equal((await marketPage('owner',0,page.items[0].tier)).items[0].mine,true)
  assert.ok(!JSON.stringify(page).includes('owner'))
  const buy=offerFor(page.items[0])
  await assert.rejects(changeMarket('a',{...buy,expectedPrice:1}),{status:409})
  await assert.rejects(changeMarket('a',{...buy,parts:{}}),{status:400})
  await assert.rejects(changeMarket('owner',{...buy,revision:4}),{status:403})
  await assert.rejects(changeMarket('other',buy),{status:409})
  await changeMarket('owner',{...buy,revision:4,action:'cancel'})
  const listed=await changeMarket('owner',{...list,revision:5})
  await assert.rejects(changeMarket('a',buy),{status:409})
  const order=offerFor(listed.sets[0])
  const bought=await Promise.all(Array.from({length:4},()=>changeMarket('a',order)))
  for(const state of bought){
    assert.equal(state.sets.length,1)
    assert.equal(state.sets[0].id,setId)
    assert.equal(state.available,2)
    assert.equal(state.look.scene,'polar')
  }
  const retry=await changeBeast('owner',request,true)
  assert.deepEqual(retry.batch,minted.batch)
  assert.equal(retry.sets.length,0)
  assert.equal(retry.available,33)
  assert.equal((await getPetWallet('owner')).market.sold,8)
  await assert.rejects(changeBeast('owner',{setId,revision:retry.revision},false),{status:403})
  const relist=await changeMarket('a',{...list,revision:bought[0].revision,expectedPrice:9})
  const back=await changeMarket('owner',offerFor(relist.sets[0],retry.revision))
  assert.deepEqual(back.sets[0],{...minted.sets[0],transfers:2})
  assert.equal(back.available,24)
  const wallet=await getPetWallet('owner')
  assert.deepEqual(wallet.market.recent.map(x=>x.delta).sort((a,b)=>a-b),[-9,8])
  assert.ok(wallet.market.recent.every(x=>x.setId===setId && !x.buyer && !x.seller))
  assert.equal((await changeMarket('a',order)).sets.length,0)
  assert.equal((await getBeast('a')).available,11)
  const history=await tradeHistory(setId)
  assert.deepEqual(history.map(x=>x.price),[9,8])
  assert.ok(!JSON.stringify(history).includes('owner'))
}))

test('并发抢购仅扣胜者，卖家仅收到一次，竞争抽卡不能超支',()=>shop(5,async db=>{
  await marketTest(db)
  const {sets}=await changeBeast('owner',drawOne,true)
  const list=await changeMarket('owner',{action:'list',revision:1,setId:sets[0].id,expectedPrice:10})
  const order=offerFor(list.sets[0])
  const result=await Promise.allSettled(['a','b'].map(user=>changeMarket(user,order)))
  assert.equal(result.filter(r=>r.status==='fulfilled').length,1)
  const users=await Promise.all(['a','b','owner'].map(getBeast))
  assert.equal(users.flatMap(x=>x.sets).length,1)
  assert.equal(users.find(x=>x.sets.length).available,0)
  assert.equal(users[2].available,14)
  assert.equal(users[0].available+users[1].available,10)
  assert.equal(await db.collection('user_pets').countDocuments({pending:{$exists:true}}),0)
  const winner=users.find(x=>x.sets.length)
  const again=await changeMarket(winner.userId,{action:'list',revision:winner.revision,setId:sets[0].id,expectedPrice:10})
  const loser=users.find(x=>x.available===10)
  const cmd=offerFor(again.sets[0],loser.revision)
  const race=await Promise.allSettled([changeMarket(loser.userId,cmd),changeBeast(loser.userId,{...drawOne,revision:loser.revision},true)])
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1)
  assert.ok([0,9].includes((await getBeast(loser.userId)).available))
}))

test('预扣后进程中断，下一次余额查询恢复结算，重复恢复只交付一次',()=>shop(5,async db=>{
  await marketTest(db)
  const {sets}=await changeBeast('owner',drawOne,true)
  const setId=sets[0].id
  const list=await changeMarket('owner',{action:'list',revision:1,setId,expectedPrice:7})
  const pending={seller:'owner',price:7,setId,listingId:list.sets[0].listing.id}
  await db.collection('user_pets').insertOne({userId:'a',revision:1,pending})
  await Promise.all([getBeast('a'),getPetWallet('a'),getBeast('a')])
  assert.equal((await getBeast('a')).sets.length,1)
  assert.equal((await getPetWallet('a')).available,3)
  assert.equal((await getPetWallet('owner')).available,11)
  assert.equal((await tradeHistory(setId)).length,1)
}))


test('六种坐骑采用不同操作，皮肤不改性能，骑乘不倒计时，撞毁先弹出再消耗护盾',()=>{
  for(const ride of RIDES){
    const ticket={id:'test',seed:4,ride:ride.id}
    const trace=fly(ticket,MAX_SEGMENT)
    const state=replaySegment(newRun(ticket.seed,ride.model),{ticks:MAX_SEGMENT,edges:trace.edges.filter(n=>n<MAX_SEGMENT)})
    assert.equal(state.meters,Math.floor(state.scroll/METRE))
    assert.ok(state.coins>0 && state.rides>0)
    const free=RIDES.find(r=>r.model===ride.model && !r.price)
    assert.deepEqual(trace,fly({...ticket,ride:free.id}, MAX_SEGMENT))
  }
  const mounted=model=>Object.assign(newRun(1,model),{mounted:true, y:FLOOR})
  const bike=mounted('bike'), ray=mounted('ray'), drake=mounted('drake')
  for(const s of [bike,ray,drake])advance(s,true)
  assert.ok(bike.vy < ray.vy && ray.vy < 0 && drake.vy === 0)
  advance(drake,false)
  assert.ok(drake.vy < 0)
  for(let i=0;i<3;i++){advance(bike,false);advance(bike,true)}
  assert.equal(bike.jumps,2)
  const long=mounted('bike')
  for(const g of long.gates) g.x+=1300
  long.shield=true
  for(let i=0;i<600;i++)advance(long,false)
  assert.equal(long.mounted,true)
  while(long.mounted&&!long.ended)advance(long,false)
  assert.ok(!long.ended && long.bailed===long.tick && long.vy<0)
  assert.equal(long.shield,true)
})

test('喷气轻点提前刹停下坠，抬手记录独立，连按不提高上升速度上限',()=>{
  const falling=Object.assign(newRun(11),{vy:150})
  const held=Object.assign(newRun(11),{vy:150,pressed:true})
  advance(falling,true)
  advance(held,true)
  assert.ok(falling.vy<held.vy)
  assert.equal(falling.tapped,1)
  advance(falling,false)
  assert.equal(falling.released,2)
  advance(falling,true)
  assert.equal(falling.tapped,3)
  const rising=Object.assign(newRun(11),{vy:-162})
  advance(rising,true)
  assert.equal(rising.vy,-164)
  assert.deepEqual(replaySegment(Object.assign(newRun(11),{vy:150}),{ticks:3,edges:[0,1,2]}),falling)
})

test('问号骰子只用本局种子，续跑同步，六种龙均可出现，皮肤不能指定龙种',()=>{
  const seen = new Set()
  for(let i=0;i<256;i++){
    const seed = Math.imul(i,0x9e3779b1)>>>0
    const run = newRun(seed)
    const other = newRun(seed,'drake')
    const track = run.seed
    for(const s of [run,other]){
      s.pickups=[{x:PILOT_X,y:s.y,taken:0,mount:true}]
      advance(s,false)
      assert.equal(s.rides,1)
      assert.equal(s.boarded,1)
      assert.equal(s.seed,track)
    }
    assert.deepEqual(run,other)
    seen.add(run.model)
    const skin = RIDES.find(r=>r.model===run.model&&r.price)
    assert.equal(dragonSkin(run.model,[],run.dragonSeed).price,0)
    assert.equal(dragonSkin(run.model,[skin.id],run.dragonSeed).id,skin.id)
    const copy=structuredClone(run)
    for(const s of [copy,run]){
      s.mounted=false
      s.pickups=[{x:PILOT_X+s.scroll,y:s.y,taken:0,mount:true}]
    }
    advance(run,true)
    assert.deepEqual(replaySegment(copy,{from:1,ticks:2,edges:[1]}),run)
    assert.equal(run.rides,2)
  }
  assert.equal(seen.size,6)
})

test('导弹命中骑手和龙身都会坠毁，护盾、冲锋和主动龙息能抵挡',()=>{
  function hit(options={},dy=0){
    const s=Object.assign(newRun(8),{mounted:true},options)
    Object.assign(s.gates[0],{kind:'rocket',x:PILOT_X+1,lock:s.y+dy})
    advance(s,false)
    return s
  }
  for (const s of [hit(),hit({mounted:false}),hit({},-30),hit({flipped:true,model:'gravity'},30),
    hit({mounted:false,bailed:0}),hit({model:'drake'}),hit({shield:false})]){
    assert.ok(s.ended&&s.crashed)
    assert.equal(s.blast,s.tick)
    assert.equal(s.gates[0].broken,true)
    advance(s,true)
    assert.equal(s.tick,1)
  }
  assert.equal(hit({},-48).ended,false)
  const shield=hit({shield:true})
  assert.ok(!shield.ended&&shield.mounted)
  assert.equal(shield.shield,false)
  assert.equal(shield.blocked,'shield')
  const rush=hit({power:'rush',powerUntil:10})
  assert.equal(rush.blocked,'rush')
  assert.equal(rush.crashed,false)
  const warp=Object.assign(newRun(8,'blink'),{mounted:true,y:200})
  Object.assign(warp.gates[0],{kind:'rocket',x:PILOT_X+1,lock:164})
  advance(warp,true)
  assert.equal(warp.crashed,false,'瞬移路径本身不承受伤害')
})

test('导弹提前锁定，喷火拦截仅在俯冲生效，激光预警无伤害',()=>{
  for(const down of [true,false]){
    const s=Object.assign(newRun(1,'drake'),{mounted:true})
    Object.assign(s.gates[0],{kind:'rocket', x:PILOT_X+17, lock:s.y})
    advance(s,down)
    assert.equal(s.gates[0].broken,down)
    assert.equal(s.blast===s.tick,down)
  }
  const s=newRun(1)
  s.y=FLOOR
  Object.assign(s.gates[0],{kind:'laser',x:PILOT_X+60,center:FLOOR})
  advance(s,false)
  assert.equal(s.crashed,false)
  while(!s.ended)advance(s,false)
  assert.equal(s.next,0)
  assert.equal(s.crashed,true)
})

test('金币按开局种子回放，装备不影响龙种，伪造数值无效，重复结算只累计一次',()=>shop(0,async db=>{
  const change=(ride,revision,expectedPrice=0)=>changeBeast('owner',{ride,revision,expectedPrice},false)
  await assert.rejects(change('frost',0,480),{status:409})
  const state=await change('ash',0)
  assert.equal(state.active,false)
  const ticket=await startRun('owner')
  assert.ok(!('ride' in ticket))
  await change('surf',state.revision)
  const trace=fly(ticket,600)
  const expected=replayRun(ticket.seed,trace)
  const results=await Promise.all(Array.from({length:4},()=>finishRun('owner',{...trace,coins:99999,ride:'surf'},new Date(Date.now()+91000))))
  for (const result of results) {
    assert.equal(result.coins,expected.coins)
    assert.equal(result.gross,flightCredit(expected.meters,expected.coins,0,ticket).sparks)
    assert.equal(result.sparks,net(result.gross))
    assert.deepEqual(result.odds,expected.slotAt>0?runOdds(expected.meters):[])
  }
  assert.equal((await getBeast('owner')).available,results[0].sparks)
  assert.equal((await db.collection('star_progress').findOne({_id:'owner'})).runCoins,undefined)
}))

test('保留已解锁的坐骑，新增飞行只给火花',()=>shop(0,async db=>{
  await db.collection('user_pets').insertOne({userId:'owner',ridePurchases:[{ride:'oni',price:360,createdAt:'2026-01-01'}]})
  await db.collection('star_progress').insertOne({_id:'owner',runCoins:449})
  const before=await getBeast('owner')
  assert.deepEqual(before.skins.sort(),['oni','race'])
  const t=await startRun('owner')
  const r=await finishRun('owner',fly(t,0),new Date(Date.now()+91000))
  assert.ok(r.meters<100 && !r.odds.length && !r.dailyFlight)
  const after=await getBeast('owner')
  assert.equal(after.available,r.sparks)
  assert.deepEqual(after.skins.sort(),['oni','race'])
  const equipped=await changeBeast('owner',{ride:'race',revision:0,expectedPrice:0},false)
  assert.equal(equipped.ride,'race')
  assert.equal((await getPetWallet('owner')).spent,0)
}))

test('提前解锁坐骑仅扣火花，拒绝旧价、超支和重复购买，后续抽卡不重复掉落',()=>shop(36,async db=>{
  const change=(ride,revision,expectedPrice=0)=>changeBeast('owner',{ride,revision,expectedPrice},false)
  await assert.rejects(change('race',0,160),{status:409})
  await assert.rejects(change('race',0,0),{status:409})
  await assert.rejects(change('oracle',0,90),{status:409})
  const purchases=await Promise.allSettled([change('race',0,36),change('petal',0,36)])
  assert.equal(purchases.filter(p=>p.status==='fulfilled').length,1)
  const after=await getBeast('owner')
  assert.equal(RIDES.length,36)
  assert.equal(after.available,0)
  assert.equal(after.skins.length,1)
  assert.equal((await change(after.ride,after.revision)).available,0)
  assert.equal((await getPetWallet('owner')).spent,36)
  assert.equal((await db.collection('user_pets').findOne({userId:'owner'})).sparkRides.length,1)
  assert.deepEqual(rollRides(10,after.skins,()=>8),[])
  const rewards=rollRides(10,after.skins,()=>0)
  assert.equal(new Set(rewards).size,10)
  assert.ok(!rewards.includes(after.ride))
  assert.equal(MILESTONES.length,12)
  assert.equal(earnedSkins(20000,after.skins).length,12)
  assert.deepEqual(rollRides(10,RIDES.map(r=>r.id),()=>0),[])
}))

test('水平金币阵列每组有一至三排，列距固定，避开问号骰子和道具',()=>{
  for (const seed of [1,12345,0xffffffff,4321]) {
    const {gates,pickups}=newRun(seed)
    const heights=new Set()
    for(let i=1;i<pickups.length;i++)assert.ok(pickups[i].x>=pickups[i-1].x)
    let start=PILOT_X
    for(const gate of gates){
      const segment=pickups.filter(p=>p.x>start && p.x<gate.x)
      const coins=segment.filter(p=>!p.mount&&!p.power)
      const rows=[...new Set(coins.map(p=>p.y))]
      assert.ok(rows.length>=1 && rows.length<=3)
      heights.add(rows.length)
      const xs=[...new Set(coins.map(p=>p.x))]
      for(const x of xs)assert.deepEqual(coins.filter(p=>p.x===x).map(p=>p.y),rows)
      for(let j=1;j<rows.length;j++)assert.equal(rows[j]-rows[j-1],16)
      for(let j=1;j<xs.length;j++)assert.ok(xs[j]-xs[j-1]===18 || xs[j]-xs[j-1]>=55)
      for(const prize of segment.filter(p=>p.mount||p.power)) assert.ok(xs.every(x=>Math.abs(x-prize.x)>=27))
      start=gate.x
    }
    assert.deepEqual([...heights].sort(),[1,2,3])
  }
})

test('赛道速度和收益逐档递增，激光最短预警超过 1.5 秒，回放拒绝切换赛道',()=>{
  let priorSpeed=0, priorUnits=0
  for (const track of TRACKS.keys()) {
    const pace=speed(999999,track)
    assert.ok(pace>priorSpeed)
    assert.ok((LASER_WARN-LASER_ON)/pace>=1.5)
    const units=flightUnits(100,40,track)
    assert.ok(units>priorUnits)
    priorSpeed=pace; priorUnits=units
    const s=newRun(123,'bike',track)
    const trace={ticks:10,edges:[],track}
    assert.equal(replaySegment(s,{...trace,track:track+1}),null)
    assert.equal(replaySegment(s,trace).track,track)
  }
})

test('全服只发行一次，尾库存并发只能一人成功，转手后仍不回池',()=>shop(10, async db=>{
  await marketTest(db)
  const parts=[]
  const skins=slot=>CARDS.filter(c=>c.slot===slot&&c.tier!=='N').map(c=>c.skin)
  for(const head of skins('head'))for(const body of skins('body'))for(const back of skins('back'))parts.push({head,body,back})
  assert.equal(new Set(parts.map(combinationKey)).size,63*39*63)
  const last=parts.splice(parts.findIndex(p=>p.head==='eclipse'&&p.body==='sprout'&&p.back==='solar'),1)[0]
  assert.equal(drawSets(1,()=>0,String,'now',new Set(parts.map(combinationKey)))[0].tier,'SSR')
  const col=db.collection('user_pets')
  for(let i=0;i<parts.length;i+=500){
    await col.insertOne({userId:'mint-'+i,packs:[{items:parts.slice(i,i+500).map(parts=>({parts}))}]})
  }
  await assert.rejects(col.insertOne({userId:'duplicate',packs:[{items:[{parts:parts[0]}]}]}),{code:11000})
  const results=await Promise.allSettled(['a','b'].map(id=>changeBeast(id,drawOne,true)))
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
  assert.equal(results.find(x=>x.status==='rejected').reason.status,409)
  const winner=results.find(x=>x.status==='fulfilled').value
  assert.deepEqual(winner.sets[0].parts,last)
  const loser=winner.userId==='a'?'b':'a'
  assert.equal((await getBeast(loser)).available,10)
  const listing=await changeMarket(winner.userId,{action:'list',revision:1,setId:winner.sets[0].id,expectedPrice:1})
  await changeMarket('owner',offerFor(listing.sets[0]))
  await assert.rejects(changeBeast(loser,drawOne,true),{status:409})
  assert.equal((await getBeast(loser)).available,10)
}))


test('职业限定部件必须逐项满足，三件跨组时要满足所有组，缺项不会降级或放行',()=>{
  const all=atlasIndustries.map(i=>i.industryId)
  assert.equal(careerPool(all).size,0)
  assert.equal(careerPool([]).size,CAREER_DROPS.length)
  for(const rule of CAREER_DROPS){
    assert.ok(CARDS.some(c=>c.id===rule.part))
    for(const id of rule.ids)assert.ok(careerPool(all.filter(i=>i!==id)).has(rule.part))
    assert.ok(!careerPool(rule.ids).has(rule.part))
  }
  const desired='cyborg/rally/rescue'
  const eligible=[...new Set(CAREER_DROPS.filter(r=>['head-cyborg','body-rally','back-rescue'].includes(r.part)).flatMap(r=>r.ids))]
  const issued=new Set()
  for(const head of CARDS.filter(c=>c.slot==='head'))for(const body of CARDS.filter(c=>c.slot==='body'))for(const back of CARDS.filter(c=>c.slot==='back')){
    const key=[head.skin,body.skin,back.skin].join('/')
    if(key!==desired)issued.add(key)
  }
  const draw=(ids,n=1)=>drawSets(n,()=>0,String,'now',issued,ids)
  assert.equal(draw(eligible,10).length,0)
  for(const id of eligible)assert.equal(draw(eligible.filter(item=>item!==id)).length,0)
  assert.equal(combinationKey(draw(eligible)[0].parts),desired)
})

test('个人抽卡只信服务端首次点亮记录，同一行业两人只算一项，去好友后资格保留',()=>shop(20,async db=>{
  await assert.rejects(changeBeast('owner',{...drawOne,careers:['web-frontend','web-backend']},true),{status:400})
  for(const [userId,industryId] of [['p1','web-frontend'],['p2','web-frontend'],['p3','web-backend']]){
    await db.collection('users').insertOne({id:userId})
    await db.collection('user_cards').insertOne({userId,industryId})
    await db.collection('connections').insertOne({userLow:'owner',userHigh:userId})
    const account=await getBeast('owner')
    assert.equal(careerPool(account.careers).has('head-cyborg'),userId!=='p3')
  }
  await db.collection('connections').deleteMany({userLow:'owner'})
  const after=await changeBeast('owner',drawOne,true)
  assert.deepEqual(after.careers.sort(),['web-backend','web-frontend'])
  assert.deepEqual((await getBeast('other')).careers,[])
}))

test('重装悬停与落地震击、反转重力、光环瞬移和冷却各自独立',()=>{
  const mech=Object.assign(newRun(3,'mech'),{y:FLOOR,mounted:true})
  for(let i=0;i<52;i++)advance(mech,true)
  assert.equal(mech.vy,18)
  assert.ok(mech.y<110)
  mech.gates[0].x+=22
  while(mech.tick<100&&mech.impact<0)advance(mech,false)
  assert.equal(mech.y,FLOOR)
  assert.equal(mech.gates[0].broken,false,'震波尚未接触电网')
  const high=structuredClone(mech)
  high.gates[0].center=56
  for(let i=0;i<16;i++){advance(high,false);advance(mech,false)}
  assert.equal(high.gates[0].broken,false,'震击不影响高空电网')
  assert.ok(mech.gates[0].broken&&mech.mounted)
  const g=Object.assign(newRun(1,'gravity'),{mounted:true})
  advance(g,true);assert.ok(g.flipped&&g.vy<0)
  advance(g,true);assert.ok(g.flipped)
  advance(g,false);advance(g,true);assert.ok(g.flipped)
  while(g.tick<12)advance(g,false)
  advance(g,true);assert.ok(!g.flipped&&g.vy>0)
  const b=Object.assign(newRun(1,'blink'),{mounted:true})
  advance(b,true);advance(b,false);advance(b,true)
  assert.equal(b.y,blinkTarget(1))
  while(b.tick<22)advance(b,false)
  advance(b,true);assert.equal(b.y,blinkTarget(1))
  while(b.tick<BLINK_COOLDOWN)advance(b,false)
  advance(b,true);assert.equal(b.y,blinkTarget(BLINK_COOLDOWN+1))
  const hit=Object.assign(newRun(1,'blink'),{mounted:true})
  Object.assign(hit.gates[0],{x:PILOT_X,center:blinkTarget(1)})
  advance(hit,true)
  assert.equal(hit.mounted,false)
  const bike=Object.assign(newRun(1,'bike'),{mounted:true,jumps:1})
  Object.assign(bike.gates[0],{x:PILOT_X+38,center:bike.y})
  advance(bike,true)
  assert.ok(bike.gates[0].broken&&bike.mounted)

})
test('三张牌覆盖 22100 种组合，A23 与 QKA 成顺，每次发牌只排除本手已拿的牌',()=>{
  const counts=HANDS.map(()=>0)
  for(let a=0;a<52;a++)for(let b=a+1;b<52;b++)for(let c=b+1;c<52;c++)counts[handRank([a,b,c])]++
  assert.deepEqual(counts,[16440,3744,720,1096,48,52])
  assert.equal(handRank([2,0,1]),4)
  assert.equal(handRank([11,25,0]),2)
  assert.equal(handRank([1,0,25]),0)
  for(const held of [[],[0],[51,0],[27,26]]){
    const deck=Array.from({length:52},(_,i)=>i).filter(i=>!held.includes(i))
    assert.deepEqual(deck.map((_,i)=>gateCard({draw:(i+.5)/deck.length},held)),deck)
  }
})

test('三张牌同帧触发无敌，六档冲刺按距离结束，不消耗护盾，可立刻再集牌',()=>{
  for(const [rank,hand] of [[0,14,17],[0,13,17],[0,1,15],[0,1,3],[0,1,2],[0,13,26]].entries()){
    const s=Object.assign(newRun(1),{hand:hand.slice(0,2),shield:true})
    s.pickups=[]
    const g=s.gates[0]
    Object.assign(g,{x:PILOT_X+1,center:s.y,y:s.y,lucky:false,draw:(hand[2]-2+.5)/50})
    advance(s,false)
    assert.ok(g.broken&&rushing(s)&&s.shield&&!s.ended)
    assert.deepEqual(s.hand,[])
    assert.deepEqual(s.lastHand,hand)
    assert.equal(s.handRank,rank)
    const start=s.scroll
    assert.equal(s.rushEnd,start+HANDS[rank].meters*METRE)
    Object.assign(g,{x:PILOT_X+s.scroll,center:s.y,y:s.y,broken:false,picked:false,draw:0})
    advance(s,false)
    assert.deepEqual(s.hand,[0])
    s.gates.forEach(g=>g.x+=1500)
    while(rushing(s)&&!s.ended)advance(s,false)
    assert.ok(!s.ended && s.scroll>=s.rushEnd && s.scroll-s.rushEnd<speed(s.tick)/HZ)
    Object.assign(g,{x:PILOT_X+s.scroll,center:s.y,broken:false})
    advance(s,false)
    assert.equal(s.shield,false)
  }
})

test('拾龙保护覆盖 90 帧，护盾不被提前消耗，失去坐骑后 120 米内不再发龙',()=>{
  const ride = () => {
    const s=newRun(1)
    s.pickups=[{x:PILOT_X,y:s.y,mount:true,taken:0}]
    advance(s,false)
    assert.ok(guarding(s))
    return s
  }
  for (const age of [MOUNT_GUARD-1,MOUNT_GUARD]){
    const s=ride()
    s.shield=true
    s.tick=s.boarded+age-1
    Object.assign(s.gates[0],{kind:'rocket',x:PILOT_X+s.scroll,lock:s.y})
    advance(s,false)
    assert.equal(s.shield,age<90)
    assert.equal(s.blocked,age<90?'mount':'shield')
  }
  const s=ride()
  s.tick+=MOUNT_GUARD
  Object.assign(s.gates[0],{x:PILOT_X+s.scroll,center:s.y})
  advance(s,false)
  assert.ok(!s.mounted&&!s.ended)
  const here=s.scroll+PILOT_X
  assert.ok(!canMount(s,here+1199))
  assert.ok(canMount(s,here+1200))
  s.pickups=[{x:here,y:s.y,mount:true,taken:0}]
  advance(s,false)
  assert.ok(!s.mounted&&s.coins===1)
})

test('骰子间隔 14 组，后段日常障碍更密，护盾低频刷新',()=>{
  const s=newRun(30)
  let seen=0,shields=0
  const dice=[], early=[],late=[]
  while(!s.ended && s.tick<9600){
    const base=s.index-s.gates.length
    for(;seen<s.index;seen++){
      const g=s.gates[seen-base]
      const prev=s.gates[seen-base-1]?.x??PILOT_X
      const drops=s.pickups.filter(p=>p.x>prev&&p.x<g.x)
      if(drops.some(p=>p.mount))dice.push(seen)
      else if(g.kind==='arc'||g.kind==='rotor'){
        if(prev<200*METRE)early.push(g.x-prev)
        if(prev>750*METRE)late.push(g.x-prev)
      }
    }
    advance(s,steer(s))
  }
  assert.ok(dice.length>=8)
  dice.forEach((gate,i)=>assert.equal(gate,1+i*14))
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
  assert.ok(mean(late)<mean(early))
  let gates=0
  for(let seed=1;seed<=500;seed++){
    const stage=newRun(seed)
    shields+=stage.pickups.filter(p=>p.power==='shield').length
    gates+=stage.gates.length
  }
  assert.ok(shields>gates/200 && shields<gates/35)
})

test('赛道七种掉落可复算，开局不能自选掉落专属道具，破盾、缓流及星屑轨迹各有独立判定',()=>{
  const drops=new Set()
  for(let seed=1;seed<=32;seed++){
    const items=newRun(seed).pickups.filter(p=>p.power).map(p=>p.power)
    assert.deepEqual(items,newRun(seed).pickups.filter(p=>p.power).map(p=>p.power))
    items.forEach(p=>drops.add(p))
  }
  assert.equal(drops.size,7)
  assert.ok(drops.has('slot'))
  const run=newRun(7)
  const trial=newRun(7,undefined,0,false)
  assert.deepEqual(run.gates.map(({cache:_cache,...gate})=>gate),trial.gates)
  assert.equal(trial.hunt,undefined)
  assert.ok(!trial.pickups.some(p=>p.power==='slot'))
  assert.equal(replaySegment(newRun(7),{ticks:1,edges:[],starter:'slot'}),null)
  startPower(run,'magnet')
  run.shield=true
  run.pickups=[0,100].map(dx=>({power:'slot',x:PILOT_X+dx,y:run.y,taken:0}))
  advance(run,false)
  assert.equal(run.slotAt,1)
  assert.ok(run.shield && run.power==='magnet')
  assert.equal(run.pickups[1].power,undefined)
  for(const power of ['shield','slow','stream']){
    const s=newRun(1)
    assert.equal(replaySegment(newRun(1),{ticks:1,edges:[],starter:power}),null)
    s.pickups=[{power,x:PILOT_X,y:s.y,taken:0}]
    advance(s,false)
    if(power==='shield')assert.equal(s.shield,true)
    else assert.equal(s.power,power)
    const before=s.scroll
    if(power==='shield')Object.assign(s.gates[0],{x:PILOT_X+3,center:s.y})
    if(power==='stream')s.powered-=11
    advance(s,false)
    if(power==='shield'){
      assert.ok(!s.shield&&!s.crashed&&s.gates[0].broken)
      s.pickups=[{power,x:PILOT_X+s.scroll,y:s.y,taken:0}]
      advance(s,false)
      assert.equal(s.shield,true)
      assert.equal(s.coins,0)
      s.pickups=[{power,x:PILOT_X+s.scroll,y:s.y,taken:0}]
      advance(s,false)
      assert.equal(s.coins,3)
    }
    if(power==='slow')assert.ok(s.scroll-before<speed(2)/HZ*.6)
    if(power==='stream')assert.equal(s.coins,3)
  }
})
test('后程持续加速，距离与金币线性计奖，短局累计不封顶',()=>{
  for(let i=0;i<4;i++){
    assert.ok(speed(120*HZ,i)>speed(60*HZ,i)&&speed(60*HZ,i)>speed(45*HZ,i))
    assert.equal(flightUnits(800,0,i)-flightUnits(700,0,i),flightUnits(100,0,i))
    assert.equal(flightUnits(800,10,i)-flightUnits(800,0,i),flightUnits(30,0,i))
    let day={dailyUnits:0,dailyBonus:0,runDate:'2026-12-20'}
    for(let n=0;n<60;n++) day=flightCredit(100,40,i,day)
    assert.equal(dayUnits(day),60*flightUnits(100,40,i))
    assert.ok(dayUnits(day)>100000)
    assert.equal(day.dailyBonus,0)
  }
})

test('触发三种赛道道具和险避奖励，挑战奖励只发一次',()=>{
  for(const power of ['double','rush','magnet']){
    const s=newRun(1)
    s.pickups=[{power,x:PILOT_X,y:s.y,taken:0},{x:PILOT_X,y:s.y+(power==='magnet'?73:0),taken:0}]
    advance(s,false)
    assert.equal(s.power,power)
    assert.equal(s.coins,power==='double'?2:1)
    if(power==='rush'){
      const gate=s.gates[0]
      for(const [kind,center,dx] of [['arc',s.y,51],['arc',FLOOR,0],['laser',s.y,22],['rocket',s.y,35]]){
        Object.assign(gate,{kind,center,x:PILOT_X+s.scroll+dx,lock:s.y})
        advance(s,false)
        assert.equal(gate.broken,false)
      }
      Object.assign(gate,{kind:'arc',x:PILOT_X+s.scroll,center:s.y})
      advance(s,false)
      assert.ok(gate.broken && s.blast===s.tick)
    }
  }
  const s=Object.assign(newRun(1),{near:2,y:FLOOR})
  s.pickups=[]
  Object.assign(s.gates[0],{x:PILOT_X-62,close:true})
  advance(s,false)
  assert.equal(s.near,3)
  assert.equal(s.coins,6)
  while(!s.ended)advance(s,false)
  assert.equal(s.crashed,true)
  assert.equal(s.next,1)
  const t=Object.assign(newRun(1),{tick:599,scroll:999,coins:50,rides:1})
  t.pickups=[]
  advance(t,false);advance(t,false)
  assert.equal(t.coins,60)
})

test('开局道具只能三选一，回放按实际效果结算并拒绝非法道具', () => {
  for (const starter of ['magnet', 'double', 'rush']) {
    const s = newRun(1)
    startPower(s, starter)
    advance(s, false)
    startPower(s, starter === 'rush' ? 'double' : 'rush')
    assert.equal(s.power, starter)
    assert.equal(s.powerUntil, HZ * (starter === 'rush' ? 3 : 4))
    while (!s.ended) advance(s, false)
    const trace = { id: 'X', ticks: s.tick, edges: [], starter }
    assert.deepEqual(replayRun(1, trace), s)
    for (const invalid of ['constructor', ['rush'], null, 'bonus']) {
      assert.equal(replayRun(1, { ...trace, starter: invalid }), null)
    }
  }
})

test('完成与收款分离，旧奖励保留，跨日并发领取一次，收支相符',()=>shop(0,async db=>{
 const now=new Date('2026-08-02T11:08:00Z')
 await db.collection('star_progress').insertOne({_id:'owner',intro:{profile:1}})
 await db.collection('posts').insertOne({id:'post01',type:'note',visibility:'public',authorId:'owner',body:'我们讨论了十种新行业的技术落地路径以及实施中的实践经验。'.repeat(4),createdAt:now.toISOString()})
 await Promise.all(Array.from({length:5},()=>awardDaily('owner',now)))
 const notices=await takeNotices('owner')
 assert.deepEqual(notices.map(r=>r.kind).sort(),['post','week'])
 assert.deepEqual(await takeNotices('owner'),[])
 await awardDaily('owner',now)
 assert.deepEqual(await takeNotices('owner'),[])
 assert.equal((await getPetWallet('owner')).available,1)
 const p=await starProgress('owner',new Date(+now+86400000))
 assert.equal(p.pending.length,3)
 assert.deepEqual(p.grants,{})
 assert.deepEqual(p.chests,[])
 await assert.rejects(claimTask('owner','profile'),{status:409})
 await assert.rejects(claimTask('other',p.pending[0].key),{status:409})
 await assert.rejects(claimTask('owner','$set.key'),{status:400})
 for(const task of p.pending){
 const res=await Promise.allSettled(Array.from({length:8},()=>claimTask('owner',task.key,now)))
 assert.equal(res.filter(it=>it.status==='fulfilled').length,1)
 }
 assert.equal((await getPetWallet('owner')).available,9)
 const history=await sparkHistory('owner',await starProgress('owner'),[])
 assert.equal(history.reduce((s,g)=>s+g.amount,0),9)
 assert.equal(history.length,4)
}))
test('无尽跑酷，首个存档完成任务，无缝恢复超 900 米，重试和退出不重复发放',()=>shop(0,async db=>{
 const now=new Date('2026-08-02T11:08:00Z')
 const ticket=await startRun('owner',now)
 // Any seed works whose autopilot run outlasts the five checkpoints. Power-up
 // lengths reshape the course, so recheck the margin after changing them.
 await db.collection('star_progress').updateOne({_id:'owner'},{$set:{'run.seed':4}})
 const run=newRun(4)
 const edges=[]
 let from=0
 for(const end of [600,2400,4200,4800,6000]){
 while(run.tick<end&&!run.ended){
 const on=steer(run)
 if(on!==run.pressed)edges.push(run.tick)
 advance(run,on)
 }
 assert.ok(!run.ended)
 const trace={id:ticket.id,from,ticks:run.tick,edges:edges.splice(0)}
 const at=new Date(+now+end*1000/60+100)
 const [res,copy]=await Promise.all([finishRun('owner',trace,at,true),finishRun('owner',trace,at,true)])
 assert.deepEqual(res,copy)
 assert.equal(res.bonus,0)
 assert.equal(res.sparks,net(res.gross))
 assert.equal(res.gross,flightUnits(run.meters,run.coins)/10000)
 assert.equal(res.dailyFlight,end===600?2:undefined)
 const progress=await starProgress('owner',at)
 assert.deepEqual(progress.grants,{flight:2})
 assert.equal(progress.pending.length,2+Number(run.meters>=300)+Number(run.meters>=1000)+Number(run.meters>=2000))
 assert.equal((await getPetWallet('owner')).available,res.sparks)
 assert.ok(run.gates.length<24)
 from=end
 }
 assert.equal(run.meters,Math.floor(run.scroll/METRE))
 assert.ok(run.meters>1600)
 const at=new Date(+now+170000)
 const active=await gameLogs({status:'pending'},at)
 assert.equal(active.total,1)
 assert.equal(active.rows[0].state,'checkpoint')
 assert.equal(active.rows[0].ticks,from)
 const done=await finishRun('owner',{id:ticket.id,from,ticks:from,exit:true,edges:[]},at)
 await logProgress('owner',{id:ticket.id,started:+now},{...done,meters:100},600,'checkpoint',at)
 const log=await gameLogs({},at)
 assert.deepEqual([log.total,log.best,log.paid,log.players],[1,done.meters,done.sparks,1])
 assert.equal(log.rows[0].state,'exit')
 assert.equal(log.rows[0].gross,done.gross)
 assert.equal(log.rows[0].share,done.share)
 assert.equal(log.rows[0].rides,done.rides)
 assert.equal(log.rows[0].coins,done.coins)
 assert.equal((await getPetWallet('owner')).available,done.sparks)
 assert.equal(Object.keys((await db.collection('star_progress').findOne({_id:'owner'})).flights).length,1)
}))

test('三项日常和三个宝箱分别领取，保留旧版当日奖励，余额不会提前增加',()=>shop(0,async db=>{
 const now=new Date('2026-09-17T12:20:00Z')
 await db.collection('star_progress').insertOne({_id:'owner',days:{'2026-09-17':'post'}})
 const createdAt=now.toISOString()
 const post={type:'note',visibility:'public',createdAt,body:'我们讨论了十种新行业的技术落地路径以及实施中的实践经验。'.repeat(4)}
 await db.collection('posts').insertMany(['owner','peer1','peer2'].map(authorId=>({...post,authorId,id:authorId})))
 await db.collection('post_comments').insertMany(['peer1','peer2'].map(postId=>({postId,authorId:'owner',body:post.body+postId,createdAt})))
 const ticket=await startRun('owner',new Date(+now-90000))
 // Exit exactly at the daily threshold. Coasting to a crash can now
 // cross a separate achievement threshold on some power-up sequences.
 const {edges}=fly(ticket)
 const run=newRun(ticket.seed)
 while(!run.ended && run.meters<GOAL)advance(run,steer(run))
 const ticks=run.tick
 const checkpoint=await finishRun('owner',{id:ticket.id,ticks,edges:edges.filter(t=>t<ticks)},now,true)
 assert.equal(checkpoint.dailyFlight,2)
 const result=await finishRun('owner',{id:ticket.id,ticks,from:ticks,edges:[],exit:true},now)
 assert.equal(result.dailyFlight,undefined)
 assert.equal(result.meters,GOAL)
 const p=await starProgress('owner',now)
 assert.equal(p.pending.length,7)
 assert.equal(p.pending.find(r=>r.kind==='post').amount,5)
 assert.deepEqual(p.chests,[1,2,3])
 assert.equal((await getPetWallet('owner')).available,Number((1+result.sparks).toFixed(4)))
 for(const t of p.pending.filter(r=>r.kind!=='week'))await claimTask('owner',t.key,now)
 assert.equal((await getPetWallet('owner')).available,Number((18+result.sparks).toFixed(4)))
 const after=await starProgress('owner',now)
 assert.deepEqual(after.pending.map(t=>t.kind),['week'])
}))
test('完整库存下，各部位的单件概率合计均为 100%',()=>{
 for(const slot of ['head','body','back']){
 const sum=CARDS.filter(c=>c.slot===slot).reduce((s,c)=>s+initialPartOdds(c.id),0)
 assert.ok(Math.abs(sum-100)<1e-9)
 }
 assert.equal(CAREER_DROPS.length,24)
})

test('全赛道累计超过旧上限仍可得奖，旧里程奖保留，跨日只计新距离和金币', () => {
  const day = {runDate:'2026-11-20',dailyUnits:100000,dailyBonus:2}
  for (const track of TRACKS.keys()) {
    assert.ok(isRunCheckpoint(600,track))
    assert.ok(!isRunCheckpoint(599,track))
    const first = flightCredit(700,20,track,day)
    assert.equal(dayUnits(first),120000+flightUnits(700,20,track))
    assert.equal(first.bonus,0)
    const saved = {...settleFlight(first).receipt,meters:700,coins:20}
    const next = flightCredit(1000,30,track,{runDate:'2026-11-21',dailyUnits:0,dailyBonus:0},saved)
    assert.equal(next.dayStartMeters,700)
    assert.equal(next.delta,flightUnits(300,10,track))
    assert.equal(next.dailyUnits,next.delta)
    assert.equal(next.sparks,flightUnits(1000,30,track)/10000)
    assert.ok(settleFlight(flightCredit(50000,500,track,day)).paidUnits>100000)
  }
})

test('跨图累计收益，伪造奖励和并发重试无效', () => shop(0,async db => {
  const logs = db.collection('star_progress')
  const now = new Date('2026-11-20T11:00:00Z')
  // Start exactly at the former gross limit after paying out 9 whole sparks.
  await logs.insertOne({_id:'owner',flightDays:{'2026-11-20':100000},runUnits:90000})
  let credited=90000,entries=0
  for (const [track,meters] of [[0,399],[0,399],[0,400],[2,300],[0,800]]) {
    const ticket = await startRun('owner',now,track)
    assert.equal(ticket.dailyBonus,0)
    await logs.updateOne({_id:'owner'},{$set:{'run.seed':30}})
    const run = newRun(30,'bike',track)
    const edges = []
    while (run.meters < meters && !run.ended) {
      const down = steer(run)
      if (down !== run.pressed) edges.push(run.tick)
      advance(run,down)
    }
    assert.equal(run.meters,meters)
    const trace = {id:ticket.id,track,ticks:run.tick,edges,exit:true,meters:8000,dailyBonus:0,bonus:999}
    now.setTime(+now+90000)
    const [first,second] = await Promise.all([finishRun('owner',trace,now),finishRun('owner',trace,now)])
    assert.deepEqual(first,second)
    assert.equal(first.bonus,0)
    const earned=flightUnits(meters,run.coins,track)
    assert.equal(first.gross,earned/10000)
    assert.equal(first.sparks,net(first.gross))
    if(first.sparks)entries++
    credited+=unitsOf(first.sparks)
    assert.equal(first.dailyBonus,0)
    assert.equal((await getPetWallet('owner')).available,credited/10000)
  }
  const log = await logs.findOne({_id:'owner'})
  assert.ok(credited>100000)
  assert.equal(log.recordDays,undefined)
  assert.equal(Object.keys(log.flights).length,entries)
  assert.equal((await startRun('owner',new Date(+now+86400000))).dailyBonus,0)
}))

test('跨局超过旧上限仍能累计，跨日只给新里程，不给零元流水，服务端核实难度',()=>shop(0,async db=>{
  const begin=new Date('2026-11-20T15:59:45Z')
  const logs=db.collection('star_progress')
  await logs.insertOne({_id:'owner',flightDays:{'2026-11-20':99999},runUnits:99999})
  const ticket=await startRun('owner',begin,3)
  assert.equal(ticket.dailyUnits,99999)
  const short={ticks:12,edges:[],id:ticket.id,exit:true,track:3,dailyUnits:0}
  const at=new Date(+begin+450)
  for(const track of [null, '1', -1, 4, 1.5]) await assert.rejects(finishRun('owner',{...short,track},at),{status:400})
  const first=await finishRun('owner',short,at)
  assert.equal(first.track,3)
  assert.equal(first.gross,flightUnits(first.meters,first.coins,3)/10000)
  assert.equal(first.sparks,net(first.gross))
  assert.ok(first.sparks>0&&first.sparks<1)
  const second=await startRun('owner',at,3)
  assert.equal(second.dailyUnits,99999+Math.round(first.gross*10000))
  const zero=await finishRun('owner',{...short,id:second.id,ticks:1},new Date(+at+500))
  assert.equal(zero.sparks,0)
  assert.deepEqual(Object.keys((await logs.findOne({_id:'owner'})).flights??{}),[ticket.id])
  const t=await startRun('owner',new Date(+at+500))
  await logs.updateOne({_id:'owner'},{$set:{'run.seed':128}})
  const input=fly({...t,seed:128},750)
  const saved=await finishRun('owner',{id:t.id,ticks:600,edges:input.edges.filter(i=>i<600)},new Date(+begin+12000),true)
  assert.equal(saved.sparks,net(saved.gross))
  const next=new Date(+begin+17000)
  const exit={id:t.id,exit:true,from:600,ticks:612,edges:input.edges.filter(i=>i>=600&&i<612)}
  await assert.rejects(finishRun('owner',{...exit,track:2},next),{status:400})
  const final=await finishRun('owner',exit,next)
  assert.equal(final.dailyUnits,flightUnits(final.meters-saved.meters,final.coins-saved.coins))
  assert.equal(final.gross,(Math.round(saved.gross*10000)+final.dailyUnits)/10000)
  assert.equal(final.sparks,net(final.gross))
  assert.ok(final.sparks>saved.sparks)
  assert.deepEqual(await finishRun('owner',exit,next),final)
  assert.equal((await getPetWallet('owner')).available,Number((9.9999+first.sparks+final.sparks).toFixed(4)))
}))

test('博客开关对其他读者有效，隐藏期间换装不重开，重新展示保留套装及坐骑',()=>shop(10,async ()=>{
  const initial=await changeBeast('owner',drawOne,true)
  const id=initial.sets[0].id
  const equip=await changeBeast('owner',{revision:1,setId:id},false)
  await assert.rejects(changeBeast('owner',{revision:2,showOnBlog:'false'},false),{status:400})
  await assert.rejects(changeBeast('owner',{revision:2,showOnBlog:false,ride:'ash'},false),{status:400})
  const hidden=await changeBeast('owner',{revision:2,showOnBlog:false},false)
  assert.equal(hidden.active,false)
  assert.equal((await getAuthorPets(['owner'])).size,0)
  await changeBeast('owner',{revision:3,ride:'ash',expectedPrice:0},false)
  assert.equal((await getAuthorPets(['owner'])).size,0)
  const visible=await changeBeast('owner',{revision:4,showOnBlog:true},false)
  assert.equal(visible.available,equip.available)
  assert.equal(visible.equipped,id)
  const pet=(await getAuthorPets(['owner'])).get('owner')
  assert.equal(pet.ride,'ash')
  assert.deepEqual(pet.beast,equip.look)
}))

test('新首发事件奖励 5 火花，旧事件仍为 1，流水与可用余额一致',()=>shop(1, async db=>{
  const event={id:'new',title:'医疗器械新进展',starOwnerId:'owner',firstReportSparks:5}
  await db.collection('industry_events').insertOne(event)
  assert.equal((await getPetWallet('owner')).available,6)
  const history=await sparkHistory('owner',await starProgress('owner'),[{event},{event:{id:'e0',title:'早前的报道'}}])
  assert.deepEqual(history.map(item=>item.amount).sort(),[1,5])
  await db.collection('industry_events').updateOne({id:event.id},{$set:{deletedAt:'now'}})
  assert.equal((await getPetWallet('owner')).available,1)
}))

test('每局扣 5% 后立即发放小数，任意切分存档都不改变到账与分成',()=>{
  const pay=(units,prior)=>settleFlight({
    sparks:units/10000,dailyUnits:units,dailyBonus:0,delta:units-(prior?.dailyUnits??0)
  },prior)
  assert.equal(pay(10526).receipt.sparks,1)
  assert.equal(pay(10527).receipt.sparks,1.0001)
  assert.equal(pay(100000).receipt.sparks,9.5)
  let prior,paid=0,shares=0
  for(const n of [319,7507,10526,10527,22667,99999]){
    const {paidUnits,shareDelta,receipt}=pay(n,prior)
    paid+=paidUnits
    shares+=shareDelta
    assert.equal(paid+shares,n)
    prior=receipt
  }
  assert.equal(paid,95000)
  assert.equal(shares,4999)
  assert.deepEqual(prior,pay(99999).receipt)
  assert.equal(pay(9999).receipt.sparks,0.95)
})

test('短局每次都有小数收益，跨午夜仅新增里程和金币到账，兼容旧存档',()=>{
  const start={runDate:'2026-12-20',dailyUnits:0,dailyBonus:0}
  let day=start,paid=0
  for(let i=0;i<14;i++){
    const {paidUnits,receipt}=settleFlight(flightCredit(300,204,0,day))
    assert.equal(receipt.sparks,.6932)
    assert.equal(paidUnits,6932)
    day=receipt
    paid+=paidUnits
  }
  assert.equal(dayUnits(day),14*flightUnits(300,204))
  assert.equal(paid,14*6932)
  assert.ok(settleFlight(flightCredit(5000,400,3,day)).paidUnits>0)
  const saved={...day,meters:300,coins:204}
  const next={...start,runDate:'2026-12-21'}
  const credit=flightCredit(500,340,0,next,saved)
  const midnight=settleFlight(credit,saved)
  assert.equal(midnight.paidUnits,credit.delta-midnight.shareDelta)
  assert.equal(midnight.receipt.dailyUnits,flightUnits(200,136))
  assert.equal(midnight.receipt.sparks,net(midnight.receipt.gross))
  // Already credited whole-spark saves retain their payout and only earn the new segment.
  const legacy=settleFlight(credit,{...saved,sparks:1})
  assert.equal(legacy.paidUnits,midnight.paidUnits)
  assert.equal(unitsOf(legacy.receipt.sparks),10000+midnight.paidUnits)
})

test('短局真实入账，重复提交不多发，次日余额和流水保留小数',()=>shop(0,async db=>{
  const logs=db.collection('star_progress')
  const now=new Date('2026-12-20T03:00:00Z')
  let paid=0
  for(let i=0;i<8;i++){
    const t=await startRun('owner',now)
    await logs.updateOne({_id:'owner'},{$set:{'run.seed':12345}})
    const trace=fly({...t,seed:12345},600)
    const input={id:t.id,ticks:600,edges:trace.edges.filter(n=>n<600),exit:true,dailyUnits:99999}
    now.setTime(+now+12000)
    const [a,b]=await Promise.all([finishRun('owner',input,now),finishRun('owner',input,now)])
    assert.deepEqual(a,b)
    assert.ok(a.gross<1 && a.sparks>0)
    assert.equal(a.sparks,net(a.gross))
    paid+=unitsOf(a.sparks)
  }
  const row=await logs.findOne({_id:'owner'})
  assert.equal(row.runUnits,paid)
  assert.equal(Object.values(row.flights).reduce((n,f)=>n+unitsOf(f.amount),0),paid)
  assert.equal((await getPetWallet('owner')).available,paid/10000)
  assert.equal((await gameLogs({},now)).paid,paid/10000)
  assert.equal(dayUnits(await startRun('owner',new Date(+now+86400000))),0)
  assert.equal((await getPetWallet('owner')).available,paid/10000)
}))

test('地图同分先到，分成锁定开局持有人，重复存档和退出只结算一次，自己的纪录与空图回收',()=>shop(0,async db=>{
  const now=new Date('2026-12-18T02:00:00Z')
  const logs=db.collection('star_progress')
  await db.collection('users').insertMany([{id:'owner'},{id:'a'},{id:'b'},{id:'retired',deactivatedAt:now}])
  await db.collection('user_cards').insertMany([{userId:'a',displayName:'青空'},{userId:'b',displayName:'星夜'}])
  await logs.insertMany([
    {_id:'b',mapBests:{t0:{meters:50,at:now},t1:{meters:900,at:now}}},
    {_id:'a',mapBests:{t0:{meters:50,at:new Date(+now-1)}}},
    {_id:'retired',mapBests:{t0:{meters:4000,at:now}}}
  ])
  const t=await startRun('owner',now)
  assert.deepEqual(t.records,[{name:'青空',meters:50,mine:false},{name:'星夜',meters:900,mine:false},null,null])
  await logs.updateOne({_id:'b'},{$set:{'mapBests.t0':{meters:151,at:now}}})
  await logs.updateOne({_id:'owner'},{$set:{'run.seed':4}})
  const trace=fly({...t,seed:4},2600)
  let from=0,paid=0,best=0,third=0
  for(const end of [600,2400,2400]){
    const input={id:t.id,from,ticks:end,edges:trace.edges.filter(n=>n>=from&&n<end),exit:end===from,holder:'b',sparks:999}
    const submit=()=>finishRun('owner',input,new Date(+now+60000),end!==from)
    const [a,b]=await Promise.all([submit(),submit()])
    assert.deepEqual(a,b)
    assert.equal(a.share,Math.floor(Math.round(a.gross*10000)/20)/10000)
    assert.equal(a.sparks,net(a.gross))
    assert.equal((await getPetWallet('a')).available,a.share)
    assert.equal((await getPetWallet('b')).available,0)
    assert.equal((await getPetWallet('owner')).available,a.sparks)
    best=a.meters
    paid=a.sparks
    from=end
  }
  assert.ok(paid>=1)
  const history=await sparkHistory('a',await starProgress('a'),[])
  assert.equal(history.length,1)
  assert.match(history[0].title,/浮空原野.*分成/)
  assert.equal(history[0].amount,(await getPetWallet('a')).available)
  const shares=(await logs.findOne({_id:'owner'})).recordShares
  assert.equal(shares.length,1)
  for(const track of [0,2]){
    const ticket=await startRun('owner',now,track)
    assert.deepEqual(ticket.records[0],{name:'玩家',meters:best,mine:true})
    assert.equal(ticket.records[2],null)
    const r=await finishRun('owner',{id:ticket.id,ticks:90,starter:'rush',edges:[],exit:true,track,holder:'b'},new Date(+now+2000))
    assert.ok(r.share>0)
    assert.equal(r.sparks,net(r.gross))
    if(track===2)third=r.meters
    assert.deepEqual((await logs.findOne({_id:'owner'})).recordShares,shares)
  }
  assert.equal((await startRun('a',now)).records[2].meters,third)
}))

test('部位榜包含所有头、身体和喷射器，按等级和全解锁初始概率排名，同档同概率并列',()=>{
  const rows=rankedParts()
  const tiers=['SSR','SR','R','N']
  assert.deepEqual(rows.map(r=>r.card.id).sort(),CARDS.filter(c=>c.slot!=='scene').map(c=>c.id).sort())
  assert.equal(rows[0].rank,1)
  for(const [i,r] of rows.entries()){
    assert.equal(r.chance,initialPartOdds(r.card.id))
    if(!i)continue
    const prev=rows[i-1]
    assert.ok(tiers.indexOf(prev.card.tier)<=tiers.indexOf(r.card.tier))
    if(prev.card.tier===r.card.tier){
      assert.ok(prev.chance<=r.chance)
      assert.equal(r.rank,r.chance===prev.chance?prev.rank:i+1)
    }
  }
  for(const rule of CAREER_DROPS)assert.ok(rows.some(r=>r.card.id===rule.part))
})

test('五色宝物 · 碰破才揭晓，守卫保底蓝色，满包看新宝物的颜色，红色可以展示与出售',()=>{
  const r=newRun(1),g=r.gates[0],colors=new Set()
  const pop=(roll,guard=false,depth=0)=>{
    r.tick++
    const c=g.cache={...makeCache(1,guard?3:0,0,PILOT_X,120),y:r.y,hp:0,depth,roll}
    assert.equal(c.id,undefined)
    advanceHunt(r,PILOT_X,false)
    assert.equal(c.taken,r.tick)
    const value=treasure(c.id)
    colors.add(value.color)
    return value.tier
  }
  assert.deepEqual([800,100,20,1,999].map(t=>pop(t)),['绿','蓝','紫','金','红'])
  assert.equal(colors.size,5)
  assert.equal(pop(800,true),'蓝')
  for(const depth of [0,5,10]){
    for(const guard of [false,true]){
      const counted={}
      for(let i=0;i<1000;i++){
        const tier=pop(i,guard,depth)
        counted[tier]=(counted[tier]??0)+1
      }
      assert.equal(counted.红,guard?3+depth:1+Math.floor(depth/5))
      assert.equal(counted.金,guard?16+6*depth:3+2*depth)
      assert.equal(counted.紫,guard?180+10*depth:44+10*depth)
      if(guard)assert.equal(counted.绿,undefined)
    }
  }
  assert.deepEqual(r.hunt.bag,Array(BAG_SIZE).fill('heart'))
  assert.equal(pop(800),'绿')
  assert.equal(r.hunt.skipped,'leaf')
  assert.equal(r.hunt.latest,'heart')
  const v=deposit(emptyVault(),r.hunt.bag)
  const next=updateVault(v,{action:'display',id:'heart'},0).vault
  assert.equal(vaultYield(next,86400000).units,4000)
  assert.equal(updateVault(next,{action:'sell',id:'heart'},86400000).units,100000)
})

test('无尽寻宝 · 四图可复现，守卫对齐射击，错过撤离口还会出现，背包保留最高价值',()=>{
  const exits=new Set()
  for(let track=0;track<4;track++){
    const run=newRun(5,undefined,track)
    assert.deepEqual(run.hunt,newRun(5,undefined,track).hunt)
    exits.add(run.hunt.exit)
    const gate=run.gates[0]
    run.tick=1
    const visit=()=>advanceHunt(run,PILOT_X,false)
    assert.ok(run.gates.every(g=>!g.cache||!('id' in g.cache)))
    gate.cache={...makeCache(5,3,0,PILOT_X+112,120),y:run.y,roll:66060}
    for(const t of [1,8,15]){run.tick=t;visit()}
    assert.equal(run.hunt.kills,1)
    assert.deepEqual(run.hunt.bag,[],'击破守卫只解锁彩泡')
    assert.equal(gate.cache.id,undefined)
    gate.cache.x=PILOT_X+37
    run.tick++
    visit()
    assert.deepEqual(run.hunt.bag,['egg'])
    for(const id of TREASURE_IDS){
      const sameTier=TREASURE_IDS.filter(k=>treasure(k).tier===treasure(id).tier)
      const base=sameTier.indexOf(id)*65536
      const target={红:999,金:1,紫:20,蓝:100,绿:800}[treasure(id).tier]
      const roll=base+(target+1000-base%1000)%1000
      gate.cache={...makeCache(1,0,0,PILOT_X,120),y:run.y,roll}
      run.tick++
      visit()
      assert.equal(gate.cache.id,id)
    }
    assert.equal(run.hunt.bag.length,BAG_SIZE)
    assert.deepEqual(run.hunt.bag.map(id=>treasure(id).tier),['红','红','红','金','金','金'])
    const first=run.hunt.exit, height=run.hunt.exitY
    assert.ok(height>=55 && height<=178)
    assert.equal(canExtract(run),false)
    run.meters=first
    visit()
    for(const d of [-1,1]){
      run.y=height+d*(EXIT_HALF_HEIGHT+1)
      assert.equal(canExtract(run),false)
      assert.equal(exitDirection(run.hunt,run.y,run.tick),d===1?'↑':'↓')
      run.y=height+d*EXIT_HALF_HEIGHT
      assert.ok(canExtract(run))
    }
    const kept=[...run.hunt.bag]
    run.meters=first+EXIT_SPAN
    assert.ok(!exitOpen(run.hunt,run.meters))
    visit()
    assert.equal(run.hunt.missed,run.tick)
    assert.deepEqual(run.hunt.bag,kept)
    assert.ok(run.hunt.exit>run.meters)
    assert.ok(!canExtract(run))
    // A new gate gets its altitude once enough of its stretch is generated.
    run.scroll=run.hunt.exit*METRE-500
    advance(run,false)
    run.meters=run.hunt.exit
    run.y=exitCenter(run.hunt,run.tick)
    assert.ok(canExtract(run))
    run.crashed=true
    assert.ok(!canExtract(run))
  }
  assert.ok(exits.size>1)
})

test('展示柜 · 只计上架时间，保留更换前利息，满柜和重复上架被拒，正常封顶',()=>{
  const day=86400000
  let v=deposit(emptyVault(),['leaf','egg','crown','phoenix'])
  assert.equal(vaultYield(v,day).units,0)
  for(const id of ['leaf','egg','crown'])v=updateVault(v,{action:'display',id},day).vault
  assert.ok(updateVault(v,{action:'display',id:'leaf'},day).error)
  assert.ok(updateVault(v,{action:'display',id:'phoenix'},day).error)
  assert.equal(vaultYield(v,day*1.5).units,2000)
  v=updateVault(v,{action:'remove',id:'egg'},day*1.5).vault
  assert.equal(vaultYield(v,day*2).units,3400)
  assert.equal(vaultYield(v,day*20).units,10000)
  const claim=updateVault(v,{action:'claim'},day*20)
  assert.equal(claim.units,10000)
  assert.equal(vaultYield(claim.vault,day*20).units,0)
  assert.ok(updateVault(claim.vault,{action:'claim'},day).error)
})

test('撤离口 · 首门固定，移动门只认实时门框，擦边错过、空包和试飞不触发',()=>{
  assert.equal(EXIT_SPAN,5)
  assert.equal(EXIT_HALF_HEIGHT,20)
  const r=newRun(20), h=r.hunt
  assert.equal(h.moving,false)
  assert.equal(exitCenter(h,0),exitCenter(h,53))
  r.meters=h.exit
  r.y=h.exitY
  r.tick=12
  advanceHunt(r,PILOT_X,false)
  assert.equal(h.entered,0)
  assert.ok(!canExtract(r))
  r.meters=h.exit+EXIT_SPAN
  r.tick++
  advanceHunt(r,PILOT_X,false)
  assert.equal(h.missed,r.tick)
  assert.equal(h.moving,true)
  r.scroll=h.exit*METRE-500
  advance(r,false)
  assert.ok(h.exitY)
  const ys=Array.from({length:144},(_,i)=>exitCenter(h,i+30))
  assert.ok(Math.max(...ys)-Math.min(...ys)>30)
  assert.ok(Math.min(...ys)-EXIT_HALF_HEIGHT>=0 && Math.max(...ys)+EXIT_HALF_HEIGHT<=240)
  r.tick=30+ys.indexOf(Math.max(...ys))
  r.meters=h.exit
  h.bag=['eye']
  r.y=h.exitY-EXIT_HALF_HEIGHT
  assert.equal(exitDirection(h,r.y,r.tick),'↓')
  assert.ok(!canExtract(r))
  r.y=exitCenter(h,r.tick)+EXIT_HALF_HEIGHT
  advanceHunt(r,PILOT_X,false)
  assert.equal(h.entered,r.tick)
  assert.ok(canExtract(r))
  const first=h.entered
  const missed=h.missed
  for(let n=0;n<10;n++){
    r.tick++
    r.y=exitCenter(h,r.tick)
    advanceHunt(r,PILOT_X,false)
    assert.equal(h.entered,first)
    assert.ok(!canExtract(r))
  }
  r.tick++
  r.meters=h.exit+EXIT_SPAN
  advanceHunt(r,PILOT_X,false)
  assert.equal(h.entered,0)
  assert.equal(h.missed,missed,'主动继续不算错过')
  assert.equal(h.moving,false)
  assert.deepEqual(h.bag,['eye'])
  assert.ok(!canExtract(newRun(4,'ray',0,false)))
})

test('撤离口 · 略过首门后在移动门冻结，分段回放和客户端同帧判定',()=>{
  const r=newRun(2),echo=newRun(2),offers=[]
  startPower(r,'rush')
  let from=0,edges=[]
  while(!r.ended && offers.length<2 && r.tick<2400){
    const down=!r.tick||steer(r,true)
    if(down!==r.pressed)edges.push(r.tick)
    advance(r,down)
    const offer=r.hunt.entered===r.tick
    assert.equal(offer,canExtract(r))
    if(offer)offers.push({gate:r.hunt.exit,moving:r.hunt.moving})
    if(isRunCheckpoint(r.tick,r.track)||r.tick===r.goalTick||offer){
      const trace={starter:'rush',from,ticks:r.tick,edges}
      assert.deepEqual(replaySegment(echo,trace),r)
      assert.equal(canExtract(echo),offer)
      edges=[]
      from=r.tick
    }
  }
  assert.deepEqual(offers.map(g=>g.moving),[false,true])
  assert.ok(offers[1].gate>offers[0].gate)
  assert.ok(r.hunt.bag.length>0)
  assert.ok(canExtract(echo))
})

test('无尽寻宝 · 仅有效撤离入库，伪造宝物、提前撤离、坠毁、普通退出、重复结算不发放',()=>shop(0,async db=>{
  const now=new Date('2026-12-23T08:00:00Z')
  const later=new Date(+now+20000)
  const logs=db.collection('star_progress')
  async function start(){
    const t=await startRun('owner',now)
    await logs.updateOne({_id:'owner'},{$set:{'run.seed':1}})
    return t.id
  }
  const s=newRun(1),edges=[]
  startPower(s,'rush')
  while(!s.ended&&s.tick<1200&&!canExtract(s)){
    const down=s.tick===0||steer(s,true)
    if(down!==s.pressed)edges.push(s.tick)
    advance(s,down)
  }
  assert.ok(canExtract(s) && s.hunt.bag.length)
  const trace={id:await start(),ticks:s.tick,edges,exit:true,extract:true,starter:'rush',cargo:{items:Array(9).fill('planet')}}
  await assert.rejects(finishRun('owner',{...trace,ticks:10,edges:edges.filter(e=>e<10)},later),{status:409})
  const outside=structuredClone(s)
  const outsideEdges=[...edges]
  if(steer(outside,true)!==outside.pressed)outsideEdges.push(outside.tick)
  advance(outside,steer(outside,true))
  assert.ok(exitOpen(outside.hunt,outside.meters) && !canExtract(outside))
  await assert.rejects(finishRun('owner',{...trace,ticks:outside.tick,edges:outsideEdges,y:outside.hunt.exitY},later),{status:409})
  const quit=await finishRun('owner',{...trace,extract:false},later)
  assert.equal(quit.cargo.extracted,false)
  assert.equal((await readVault('owner')).vault.version,0)
  const crash={...fly({id:await start(),seed:1},0),exit:true,extract:true}
  await assert.rejects(finishRun('owner',crash,later),{status:409})
  trace.id=await start()
  const save={id:trace.id,starter:'rush',ticks:s.goalTick,edges:edges.filter(e=>e<s.goalTick)}
  await assert.rejects(finishRun('owner',{...save,extract:true,exit:true},later,true),{status:409})
  const saved=await finishRun('owner',save,later,true)
  assert.ok(!saved.cargo)
  assert.equal((await readVault('owner')).vault.version,0)
  const final={...trace,from:s.goalTick,edges:edges.filter(e=>e>=s.goalTick)}
  const [a,b]=await Promise.all([finishRun('owner',final,later),finishRun('owner',final,later)])
  assert.deepEqual(a,b)
  assert.deepEqual(a.cargo,{items:s.hunt.bag,extracted:true})
  assert.equal(a.sparks,quit.sparks)
  assert.deepEqual((await readVault('owner')).vault,deposit(emptyVault(),s.hunt.bag))
  assert.deepEqual((await gameLogs({q:trace.id},later)).rows[0].cargo,a.cargo)
  assert.equal((await readVault('other')).vault.version,0)
}))

test('展示柜 · 出售和利息原子入账，重复请求不多发，展示中的最后一件不可卖，收支相符',()=>shop(0,async db=>{
  const now=new Date('2026-12-23T08:00:00Z'),tomorrow=new Date(+now+86400000)
  const vault=deposit(emptyVault(),['egg','egg'])
  await db.collection('star_progress').insertOne({_id:'owner',vault})
  const perform=(command,at=now)=>changeVault('owner',{id:'egg',...command},at)
  await assert.rejects(perform({action:'sell',version:1,id:'crown'}),{status:409})
  await assert.rejects(perform({action:'sell',version:1,id:'__proto__'}),{status:409})
  await perform({action:'display',version:1})
  const once=async fn=>{
    const rows=await Promise.allSettled([fn(),fn(),fn()])
    assert.equal(rows.filter(row=>row.status==='fulfilled').length,1)
  }
  await once(()=>perform({action:'sell',version:2,amount:999}))
  await assert.rejects(perform({action:'sell',version:3}),{status:409})
  assert.equal((await getPetWallet('owner')).available,.45)
  await once(()=>perform({action:'claim',version:3},tomorrow))
  assert.equal((await getPetWallet('owner')).available,.57)
  const history=await sparkHistory('owner',await starProgress('owner',tomorrow),[])
  assert.deepEqual(history.map(e=>e.amount),[.12,.45])
  const {vault:after}=await readVault('owner',tomorrow)
  assert.equal(after.stock.egg,1)
  assert.equal(vaultYield(after,+tomorrow).units,0)
}))

test('飞行输入 · 物品边缘可拾取，幸运补牌不重复，冲刺随牌型递增',()=>{
  const s=newRun(19)
  s.pickups=[{x:PILOT_X,y:s.y+21,mount:false,taken:0},{x:PILOT_X,y:s.y+37,mount:false,taken:0,power:'shield'}]
  Object.assign(s.gates[0],{x:PILOT_X+19,y:s.y-25,center:10})
  advance(s,false)
  assert.equal(s.coins,1)
  assert.equal(s.shield,false)
  assert.equal(s.hand.length,1)
  assert.deepEqual(HANDS.map(h=>h.meters),[12,22,36,50,82,120])
  for(const hand of [[0],[1,14],[11,12],[0,2],[4,18]]){
    for(let i=0;i<100;i++){
      const c=gateCard({draw:i/100,lucky:true},hand)
      assert.ok(!hand.includes(c) && c>=0 && c<52)
      if(hand.length===2)assert.ok(handRank([...hand,c])>=2)
    }
  }
})
test('飞行输入 · 双指交接、键鼠混用、短按与暂停，掉帧后不积压旧操作',()=>{
  const input=createJetInput(),r=newRun(7),edges=[]
  function frame(expected){
    const down=input.sample(r.pressed)
    assert.equal(down,expected)
    if(down!==r.pressed)edges.push(r.tick)
    advance(r,down)
  }
  input.set(1,true,r)
  assert.ok(input.thrust)
  frame(true)
  input.set(2,true,r)
  input.set(1,false,r)
  input.set(1,false,r)
  frame(true)
  input.set('Space',true,r)
  input.set(2,false,r)
  frame(true)
  input.set('Space',false,r)
  input.set('ArrowUp',true,r)
  frame(false)
  frame(true)
  input.clear()
  frame(false)
  input.set(3,true,r)
  input.set(3,false,r)
  frame(true)
  frame(false)
  for(let i=0;i<10;i++){input.set(4,true,r);input.set(4,false,r)}
  frame(true)
  frame(false)
  frame(false)
  input.set(5,true,r)
  input.clear()
  frame(false)
  assert.deepEqual(replaySegment(newRun(7),{edges,ticks:r.tick}),r)
  Object.assign(r,{mounted:true,model:'ray'})
  input.set(1,true,r)
  frame(true)
  input.set(2,true,r)
  frame(false)
  frame(true)
  assert.equal(r.stroke,r.tick)
  r.model='drake'
  input.set(3,true,r)
  frame(true)
})

test('飞行输入 · 同时丢弃和放大招在合法帧执行，拒绝重复、过期、换物及暂停遗留指令',()=>{
  const input=createJetInput(),r=Object.assign(newRun(5,'ray'),{mounted:true,energy:CHARGE,shield:true})
  const start=structuredClone(r),actions=[]
  input.enqueue(['shield'],0)
  input.enqueue(['shield'],0)
  input.enqueue(['skill'],0)
  while(r.tick<=ACTION_INTERVAL){
    const a=input.act(r)
    if(a)actions.push(a)
    advance(r,false)
  }
  assert.deepEqual(actions,[[0,'shield'],[ACTION_INTERVAL,'skill']])
  assert.deepEqual(replaySegment(start,{edges:[],ticks:r.tick,actions}),r)
  r.hunt.bag=['leaf']
  input.enqueue(['item',0,'leaf'],r.tick)
  r.hunt.bag[0]='heart'
  r.tick+=ACTION_INTERVAL
  assert.equal(input.act(r),undefined)
  input.enqueue(['item',0,'heart'],r.tick)
  r.tick+=ACTION_INTERVAL+1
  assert.equal(input.act(r),undefined)
  input.enqueue(['item',0,'heart'],r.tick)
  input.clear()
  assert.equal(input.act(r),undefined)
  assert.deepEqual(r.hunt.bag,['heart'])
})

test('飞行输入 · 六龙满能量才可发动，技能独立生效，丢弃道具前校验原物',()=>{
  for(const model of Object.keys(SKILLS)){
    const r=Object.assign(newRun(17,model),{mounted:true,energy:CHARGE-1})
    assert.ok(!applyAction(r,[0,'skill']))
    r.energy=CHARGE
    assert.ok(applyAction(r,[0,'skill']))
    assert.equal(activeSkill(r),model)
    assert.equal(r.energy,0)
    assert.ok(!applyAction(r,[0,'skill']))
    r.pickups=[{x:PILOT_X+(model==='ray'?100:0),y:r.y,mount:false,taken:0}]
    Object.assign(r.gates[0],{x:PILOT_X+(model==='drake'?130:14),y:38,center:5})
    advance(r,false)
    assert.equal(r.coins,model==='blink'?2:1)
    assert.equal(r.shield,model==='mech')
    assert.equal(r.gates[0].broken,model==='drake')
    assert.equal(r.hand.length,model==='gravity'?1:0)
    if(model==='bike')assert.ok(r.scroll>3)
    r.tick=r.skillUntil
    assert.equal(activeSkill(r),null)
  }
  const r=Object.assign(newRun(1),{power:'slow',slotAt:9,shield:true,tick:21})
  for(const cmd of [['power','slow'],['slot'],['shield']]){
    assert.ok(applyAction(r,[r.tick,...cmd]))
    r.tick+=5
    assert.ok(!applyAction(r,[r.tick,...cmd]))
  }
  assert.equal(r.power,null);assert.equal(r.shield,false);assert.ok(r.slotAt<0)
})
test('飞行输入 · 双击弃牌、丢宝、放大招跨存档一致，拒绝伪造、错序与越界',()=>{
  const seed=2070840403,r=newRun(seed),echo=newRun(seed)
  startPower(r,'magnet')
  let edges=[],actions=[],from=0,casts=0,drops=0
  for(const ticks of [600,1200]){
    while(!r.ended && r.tick<ticks){
      const on=!r.tick||steer(r)
      if(on!==r.pressed)edges.push(r.tick)
      let a
      if(r.energy===CHARGE){a=[r.tick,'skill'];casts++}
      else if(r.tick===239){a=[239,'card',0,r.hand[0]];drops++}
      else if(r.tick===966){a=[966,'item',r.hunt.bag.length-1,r.hunt.bag.at(-1)];drops++}
      if(a){assert.ok(applyAction(r,a));actions.push(a)}
      advance(r,on)
    }
    const trace={ticks,from,edges,actions,starter:'magnet'}
    for(const faulty of [null,{},[[from,'skill']],[[from,'item',0,'crown']],[[from,'card',-1,12]],[[ticks,'shield']],[[from-1,'slot']],actions.concat(actions),actions.slice().reverse()]){
      assert.equal(replaySegment(structuredClone(echo),{...trace,actions:faulty}),null)
    }
    assert.deepEqual(replaySegment(echo,trace),r)
    actions=[];edges=[];from=ticks
  }
  assert.ok(casts>=2);assert.equal(drops,2)
})
test('真实起飞校验 · 大厅等待不能抵扣飞行时间，锁定地图，伪造技能不入账',()=>shop(0,async db=>{
  const now=new Date('2026-12-24T06:00:00Z')
  const t=await lobbyTicket('owner',now)
  const at=new Date(+now+60000)
  const trace={id:t.id,exit:true,ticks:90,edges:[],track:0,starter:'rush'}
  await assert.rejects(finishRun('owner',trace,at),{status:409})
  await logLaunch('owner',t.id,0,at)
  await logLaunch('owner',t.id,3,at)
  await assert.rejects(finishRun('owner',trace,at),{status:400})
  const end=new Date(+at+2000)
  await assert.rejects(finishRun('owner',{...trace,track:3},end),{status:400})
  await assert.rejects(finishRun('owner',{...trace,actions:[[0,'skill']]},end),{status:400})
  assert.equal((await db.collection('star_progress').findOne({_id:'owner'})).runUnits,undefined)
  const actual=await finishRun('owner',trace,end)
  assert.ok(actual.sparks>0)
}))
