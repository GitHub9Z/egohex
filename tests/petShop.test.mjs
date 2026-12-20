import assert from 'node:assert/strict'
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import { readFileSync } from 'node:fs'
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
const errors = new URL('../server/errors.ts', import.meta.url)
const aliases = new Map([
  ['@server/db/mongo', connection],
  ['@server/influence/ledger', new URL('../server/influence/ledger.ts', import.meta.url).href],
  ['@server/errors', errors.href],
  ['@/lib/pixelPet', new URL('../src/lib/pixelPet.ts', import.meta.url).href],
])
const hooks = registerHooks({
  resolve(id, context, next) {
    return aliases.has(id) ? { shortCircuit: true, url: aliases.get(id) } : next(id, context)
  },
  load(url, context, next) {
    if (url !== errors.href) return next(url, context)
    const source = stripTypeScriptTypes(readFileSync(errors, 'utf8'), { mode: 'transform' })
    return { shortCircuit: true, format: 'module', source }
  },
})
const { useDb } = await import(connection)
const { getUserPet, getPetWallet, getAuthorPets, saveUserPet } = await import('../server/pet/store.ts')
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

test('只用有效首发 Star，拒绝伪造权益、低价、越级、陌生商品和超支，不发布试穿造型', () =>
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

test('两个请求竞争最后 1 Star，只能解锁一件，删事件后已有商品仍可使用', () =>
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
test('首只需主动确认，零 Star 可认领猫或狗，换品种不能再次免费或借保存造型绕过', () =>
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
