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
const { weeklyGrant } = await import('../src/lib/starRewards.ts')
const { starProgress, rewardedAtlas } = await import('../server/pet/rewards.ts')
const { EXHIBIT, layers, artBounds } = await import('../src/components/star-beast/pixelArt.ts')
const { INLAYS } = await import('../src/components/star-beast/inlays.ts')
const { JETS, jetPaths } = await import('../src/components/star-beast/jets.ts')
const { flightPoint, flightDeck, maneuvers } = await import('../src/components/star-beast/flightPath.ts')
const { drawPool, pickCard, CARDS, themeLooks, THEMES, SLOTS, INVENTORY, wear, STARTER, partName, restoreLook, ownedCards } = await import('../src/lib/starBeast.ts')
const { startRun, finishRun, claimRun } = await import('../server/pet/jetRun.ts')
const { GOAL, HZ, MAX_TICKS, runOdds, runPrize, LOT_SIZE, newRun, advance, replay } = await import('../src/lib/jetRun.ts')
hooks.deregister()

function shop(earned, run) {
  return withDatabase(async db => {
    useDb(db)
    await db.collection('user_pets').createIndex({ userId: 1 }, { unique: true })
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
    const [slot, skin] = first.drawn.split('-')
    assert.ok(SLOTS.includes(slot))
    assert.ok(results.every(r => r.drawn === first.drawn && r.available === 6 && r.revision === 1))
    for (const extra of [{ slot: 'back' }, { card: 'scene-eclipse' }, { variant: 1 }]) {
      await assert.rejects(changeBeast('owner', { ...draw, ...extra }, true), { status: 400 })
    }
    const equipped = await changeBeast('owner', { card: first.drawn, revision: 1 }, false)
    assert.equal(equipped.look[slot], skin)
    assert.equal(equipped.available, 6)
    const competing = await Promise.allSettled([1, 2].map(n =>
      changeBeast('owner', { ...draw, requestId: 'another-request-' + n, revision: 2, expectedPrice: 6 }, true)))
    assert.equal(competing.filter(r => r.status === 'fulfilled').length, 1)
    assert.equal((await getPetWallet('owner')).available, 0)
    const again = await changeBeast('owner', draw, true)
    assert.equal(again.drawn, first.drawn)
    assert.equal(again.revision, 3)
    const doc = (await getAuthorPets(['owner'])).get('owner')
    assert.deepEqual(doc.beast, equipped.look)
    assert.ok(!('draws' in doc) && !('wallet' in doc))
    assert.equal((await db.collection('user_pets').findOne({ userId: 'owner' })).draws.length, 2)
    await assert.rejects(changeBeast('owner', { ...draw, requestId: 'third-request-0000', revision: 3, expectedPrice: 6 }, true), { status: 409 })
  }))

test('全池随机抽卡的每个剩余类别等概率，类内按稀有度加权，集齐后不再扣款', () =>
  shop(596, async () => {
    let state = await getBeast('owner')
    assert.equal(state.owned.length, 4)
    const full = drawPool(state.owned)
    assert.deepEqual(full.odds.map(r => r.pct), [60, 30, 10])
    assert.deepEqual(full.slots, SLOTS)
    const counts = Array.from({ length: full.total }, (_, n) => pickCard(full, n).id)
    for (const item of full.cards) assert.equal(counts.filter(id => id === item.id).length, item.weight)
    for (let n = 0; n < 100; n++) {
      const pool = drawPool(state.owned)
      assert.equal(pool.cards.length, 100 - n)
      for (const slot of SLOTS) {
        const remaining = CARDS.some(card => card.slot === slot && !state.owned.includes(card.id))
        assert.equal(pool.slots.includes(slot), remaining)
        const tickets = pool.cards.filter(card => card.slot === slot).reduce((sum, c) => sum + c.weight, 0)
        assert.equal(tickets, remaining ? pool.total / pool.slots.length : 0)
      }
      state = await changeBeast('owner', { requestId: 'draw-request-all-' + n,
        revision: state.revision, expectedPrice: n === 0 ? 1 : 6 }, true)
      assert.equal(state.owned.length, n + 5)
      assert.ok(Number.isSafeInteger(pool.total) && pool.total < 2**48)
      assert.ok(pool.cards.some(c => c.id === state.drawn))
    }
    assert.equal(new Set(state.owned).size, 104)
    assert.equal(drawPool(state.owned).total, 0)
    await assert.rejects(changeBeast('owner', { revision: state.revision,
      requestId: 'extra-request-all-1', expectedPrice: 6 }, true), { status: 409 })
    assert.equal((await getBeast('owner')).available, 1)
  }))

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
    for(const wallet of wallets) assert.equal(wallet.available, 4)
    const progress = await starProgress('owner')
    assert.equal(progress.industries, 3)
    assert.equal(progress.milestones, 1)
    await db.collection('connections').deleteOne({userHigh:'p3'})
    assert.equal((await getPetWallet('owner')).available, 4)
    await db.collection('connections').insertOne({userLow:'owner',userHigh:'p3'})
    assert.equal((await getPetWallet('owner')).available, 4)
    assert.equal((await getPetWallet('other')).available, 1)
  }))

test('日常任务按北京时间跨日，同一日并行发文和评论各奖励一次，过滤自评、复制评论、自动与重复发文', () =>
  shop(0, async db => {
    const now = new Date('2026-08-01T15:59:58.000Z')
    const createdAt = now.toISOString()
    const post = {visibility:'public',type:'note',kind:'blog',body:'此处用文字讨论设计行业变化对作品表达的影响'.repeat(6),createdAt}
    await db.collection('posts').insertMany([
      {...post, id:'a', authorId:'x'}, {...post,id:'b',authorId:'y'}, {...post,id:'c',authorId:'owner',automation:{kind:'user_task'}},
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
    assert.ok(results.every(r => r.today === 'comment' && r.daily === 4))
    await db.collection('posts').insertOne({...post,id:'h',authorId:'owner'})
    p = await starProgress('owner',now)
    assert.equal(p.today,'comment')
    assert.deepEqual(p.grants,{comment:4,post:6})
    const trace=fly(await startRun('owner',new Date(+now-30000)))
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
    assert.equal((await getPetWallet('owner')).available, 1)
  }))

test('每张独立卡均有唯一编号、名字与造型，背包按 SSR、SR、R、N 排列', () => {
  assert.equal(EXHIBIT.length, 24)
  assert.equal(themeLooks.length,8)
  for(const look of themeLooks){
    assert.ok(THEMES[look.head])
    const [,,width,height]=artBounds(look,'back')
    assert.ok(width>=24 && height>=36,look.back+' 必须画出完整的喷射器主体和喷口')
    for(const slot of SLOTS)assert.ok(partName(look,slot))
  }
  assert.equal(new Set(EXHIBIT.map(look => partName(look, 'head'))).size, 24)
  assert.equal(new Set(CARDS.map(c => c.id)).size, 104)
  assert.equal(new Set(CARDS.map(c => c.name)).size, 104)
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
  assert.equal(jets.length, 32)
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
  assert.equal(CARDS.filter(c => c.slot === 'head').length, 32)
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
function fly({id,seed}, steerUntil = GOAL * HZ / 10) {
  const s = newRun(seed)
  const edges = []
  let held = false
  while (!s.ended) {
    const desired = s.tick < steerUntil && s.y + s.vy * .22 > s.gates[s.next].y
    if (desired !== held) edges.push(s.tick)
    held = desired
    advance(s, held)
  }
  return {id, edges, ticks:s.tick}
}

test('小喷友快跑 · 固定步长可回放，完整赛道可通过，护盾只抵消一次碰撞', () => {
  for (const seed of [1, 12345, 0xffffffff]) {
    const ticket = {seed, id:'test'}
    const all = fly(ticket, MAX_TICKS)
    assert.equal(all.ticks, MAX_TICKS)
    assert.equal(replay(seed,all), 900)
    assert.ok(replay(seed,fly(ticket,0)) < GOAL)
    assert.ok(replay(seed,fly(ticket)) >= GOAL)
    assert.equal(replay(seed,{...all, ticks:MAX_TICKS-1}), null)
    assert.equal(replay(seed,{...all, edges:[1,1]}), null)
    assert.equal(replay(seed,{...all, edges:[-1]}), null)
    assert.equal(replay(seed,{...all, edges:[0.5]}), null)
  }
  const s = newRun(1)
  s.charge = 3
  while (!s.ended) advance(s,false)
  assert.ok(s.gates[0].broken)
  assert.equal(s.charge,0)
  assert.equal(s.next,1)
})

test('跑酷结算 · 伪造里程、短局、过快、过期、换号和旧局无法领奖', () =>
  shop(0, async () => {
    const ticket = await startRun('owner')
    const trace = fly(ticket)
    const later = new Date(Date.now()+30000)
    await assert.rejects(finishRun('owner',trace),{status:400})
    await assert.rejects(finishRun('other',trace,later),{status:409})
    await assert.rejects(finishRun('owner',trace,new Date(Date.now()+601000)),{status:410})
    await assert.rejects(finishRun('owner',{...trace,ticks:1,meters:900,edges:[]},later),{status:400})
    const next = await startRun('owner')
    await assert.rejects(finishRun('owner',trace,later),{status:409})
    const short = await finishRun('owner',{...fly(next,0),meters:999,won:true},later)
    assert.equal(short.chance,0)
    await assert.rejects(claimRun('owner',next.id,later),{status:409})
    assert.ok(short.meters < GOAL)
    assert.equal((await getPetWallet('owner')).available,0)
  }))

test('跑酷概率 · 100 米起递增，中奖后 5 火花 占千分之一', () => {
  assert.deepEqual([99,100,200,300,900].map(runOdds),[0,2500,4000,5500,8500])
  for(let m=101;m<=900;m++) assert.ok(runOdds(m)>runOdds(m-1))
  for(const m of [100,101,300,900]){
    const bp=runOdds(m)
    assert.deepEqual([0,849,850,970,995,999,1000].map(n=>runPrize(bp,n*bp)),[1,1,2,3,4,5,0])
  }
})

test('跑酷奖励 · 放弃不扣次数，未中奖也只可抽一次，跨日恢复，重试不重抽', () =>
  shop(0, async db => {
    const start = new Date('2026-08-01T15:58:00Z')
    const end = new Date('2026-08-01T15:58:30Z')
    const abandoned = fly(await startRun('owner',start))
    await assert.rejects(claimRun('owner',abandoned.id,end),{status:409})
    const first = await finishRun('owner',abandoned,end)
    assert.equal(first.claimed,false)
    assert.equal(first.chance,runOdds(first.meters))
    assert.equal((await starProgress('owner',end)).runToday,null)
    const trace = fly(await startRun('owner',start))
    await assert.rejects(claimRun('owner',abandoned.id,end),{status:409})
    await finishRun('owner',trace,end)
    await assert.rejects(claimRun('other',trace.id,end),{status:409})
    const miss=await claimRun('owner',trace.id,end,()=>LOT_SIZE-1)
    assert.equal(miss.award,0)
    assert.deepEqual(await claimRun('owner',trace.id,end,()=>0),miss)
    assert.equal((await starProgress('owner',end)).runToday,0)
    const again = await startRun('owner',start)
    assert.equal(again.claimed,true)
    assert.equal(again.best,Math.max(first.meters,miss.meters))
    await finishRun('owner',fly(again),end)
    await assert.rejects(claimRun('owner',again.id,end),{status:409})
    await db.collection('star_progress').updateOne({_id:'owner'},{$set:{'days.2026-08-01':'post'}})
    assert.equal((await starProgress('owner',end)).weekly.amount,1)
    assert.equal((await getPetWallet('owner')).available,6, '历史日常保留 1 枚，周奖 1 枚，飞行只奖一次 4 枚')
    const newDay = new Date('2026-08-01T16:00:01Z')
    assert.equal((await starProgress('owner',newDay)).runToday,null)
    const next=fly(await startRun('owner',newDay))
    const later=new Date(+newDay+30000)
    const quote=await finishRun('owner',next,later)
    const batch=await Promise.all(Array.from({length:8},()=>claimRun('owner',next.id,later,()=>quote.chance*999)))
    assert.equal(batch[0].award,5)
    for(const r of batch)assert.deepEqual(r,batch[0])
    assert.equal((await getBeast('owner')).available,15)
    assert.equal((await starProgress('owner',later)).runTotal,5)
    const drawn = await changeBeast('owner',{revision:0,expectedPrice:1,requestId:'ad'.repeat(16)},true)
    assert.equal(drawn.available,14)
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
    assert.equal(row.owned.length,14)
    assert.equal(new Set(row.batch).size,10)
    assert.equal(row.revision,1)
    assert.equal((await db.collection('user_pets').findOne({userId:'owner'})).draws.length,10)
    const next=await changeBeast('owner',{...request,revision:1,expectedPrice:60,requestId:'ten-draw-request-02'},true)
    assert.equal(next.available,0)
    assert.equal(next.owned.length,24)
    assert.ok(next.batch.every(id=>!row.owned.includes(id)))
    const chosen=next.batch[8]
    const after=await changeBeast('owner',{revision:2,card:chosen},false)
    assert.equal(after.look[chosen.split('-')[0]],chosen.split('-')[1])
    assert.deepEqual((await changeBeast('owner',request,true)).batch,row.batch)
  }))

test('十连 · 余额或剩余卡片不足时整单不扣', () =>
  shop(54, async db => {
    const request={requestId:'ten-draw-request-03',expectedPrice:55,count:10,revision:0}
    await assert.rejects(changeBeast('owner',request,true),{status:409})
    assert.equal((await getBeast('owner')).available,54)
    await db.collection('industry_events').insertMany(Array.from({length:10},(_,i)=>({id:'more'+i,starOwnerId:'owner'})))
    await db.collection('user_pets').insertOne({userId:'owner',draws:CARDS.filter(c=>c.tier!=='N').slice(9).map(c=>({card:c.id,price:0,single:true}))})
    await assert.rejects(changeBeast('owner',{...request,expectedPrice:60},true),{status:409})
    assert.equal((await getBeast('owner')).available,64)
  }))

test('影响力复利按北京周一计，周内只发一次，连续活跃封顶 5 火花，断周回到基础档', () =>
  shop(0, async db => {
    const start = Date.parse('2026-08-02T16:00:00Z')
    const day = 86400000
    const at = i => new Date(start+i*day)
    const post = {visibility:'public',type:'note',kind:'blog',authorId:'owner',body:'这是周任务测试用的公开原创文章，有真实互动与不同内容。'.repeat(5)}
    await db.collection('career_task_claims').insertOne({userId:'owner',reward:150})
    const publish = i => db.collection('posts').insertOne({...post,id:'weekly-'+i,createdAt:at(i).toISOString()})
    const first=await starProgress('owner',at(0))
    assert.equal(first.weekly.earned,false)
    assert.equal(first.weekly.amount,3)
    await publish(0)
    const rows=await Promise.all(Array.from({length:8},()=>starProgress('owner',at(0))))
    for (const row of rows) assert.deepEqual(row.weekly,{influence:150,earned:true,amount:3,total:3,streak:1})
    await publish(1)
    assert.equal((await starProgress("owner",at(1))).weekly.total,3)
    const sunday=await starProgress('owner',new Date(+at(7)-1))
    assert.equal(sunday.weekly.total,3)
    for(const [i,n,total] of [[7,4,7],[14,5,12],[21,5,17],[35,3,20]]){
      await publish(i)
      const p=await starProgress('owner',at(i))
      assert.equal(p.weekly.amount,n)
      assert.equal(p.weekly.total,total)
      assert.equal(p.weekly.earned,true)
      if(i===35)assert.equal(p.weekly.streak,1)
    }
    assert.equal((await getPetWallet('owner')).available,56)
  }))

test('每个成长阶段的火花周奖励按整周复利计算，只在最终取整',()=>{
  assert.deepEqual([0,29,30,149,150,599,600,10000].map(n=>weeklyGrant(n,1).amount),[1,1,2,2,3,3,4,4])
  assert.deepEqual([1,2,3,4,5,6,7,8,900].map(n=>weeklyGrant(0,n).amount),[1,2,2,2,3,4,4,5,5])
})


test('新手奖励只发一次，外部任务复制重试不重复、不参与调度，也不挤占内置额度',()=>shop(0,async db=>{
  const {normalizeDraft,createTask,listTasks,hasUserTask,deleteTask,updateTask,listEnabledTasks,isDue,getTask} = automation
  const input = {agent:'CHATGPT',prompt:'介绍本周值得关注的设计趋势和启发',frequency:'once',enabled:true,time:'12:05'}
  for(const agent of ['toString','__proto__','unknown',1]) assert.throws(()=>normalizeDraft({...input,agent}),{status:400})
  assert.throws(()=>normalizeDraft({...input,prompt:'Authorization: Bearer secret'}),{status:400})
  await db.collection('user_cards').insertOne({userId:'owner',displayName:'王',bio:'设计师'})
  assert.equal((await getPetWallet('owner')).available,0)
  await db.collection('user_cards').updateOne({userId:'owner'},{$set:{country:'中国'}})
  assert.equal((await getPetWallet('owner')).available,1)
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
  assert.equal(designs.size,32)
})
