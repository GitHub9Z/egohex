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
const hooks = loadServerModules(new Map([['@server/db/mongo', mongo]]))
const { useDb } = await import(mongo)
const { adminDaily } = await import('../server/admin/overview.ts')
const { petMetrics } = await import('../server/admin/pets.ts')
const { recentActive } = await import('../server/admin/activity.ts')
const { listAdminUsers, getAdminUserDetail, adminUsersPage } = await import('../server/admin/inspect.ts')
const { setUserBadges } = await import('../server/admin/badges.ts')
const { listLlmCallLogs } = await import('../server/llm/logger.ts')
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

test('宠物运营按实付统计，赠送、早期宠物与已删除用户不产生虚假消费，筛选可定位主人', () =>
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
    const report = await petMetrics()
    assert.deepEqual([report.accounts, report.owners, report.adoptions, report.buyers], [3, 2, 3, 1])
    assert.deepEqual([report.adoptionSpend, report.wardrobeSpend], [2, 1])
    assert.deepEqual(report.items, [{ id: 'dino', n: 1, spent: 1 }])
    assert.equal(report.recent[0].displayName, '小雨')
    const owners = async query => (await adminUsersPage(query)).users.map(u => u.id)
    assert.deepEqual(await owners({ pet: 'owned' }), ['a', 'b'])
    assert.deepEqual(await owners({ pet: 'paid', badge: 'custom' }), ['a'])
    assert.deepEqual(await owners({ pet: 'shiba' }), ['b'])
    assert.deepEqual(await owners({ pet: 'none' }), ['c'])
    const detail = await getAdminUserDetail('a')
    assert.equal(detail.wallet.spent, 3)
    assert.deepEqual(detail.purchases.map(r => r.price), [2, 1])
    assert.equal(detail.pet.breed, 'corgi')
    await db.collection('user_pets').insertOne({userId:'c',updatedAt:createdAt,
      purchases:[{setId:'0000001',listingId:'test',price:9,createdAt}]})
    const after = await petMetrics()
    assert.equal(after.marketSpend,9)
    assert.equal(after.buyers,2)
    assert.ok((await owners({pet:'paid'})).includes('c'))
    assert.equal((await getAdminUserDetail('c')).purchases[0].label,'市场购入 #0000001')
  }))
