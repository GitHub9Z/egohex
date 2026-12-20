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
const { listAdminUsers, getAdminUserDetail } = await import('../server/admin/inspect.ts')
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
    await db.collection('users').insertMany([{ createdAt: before }, { createdAt: after }])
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
