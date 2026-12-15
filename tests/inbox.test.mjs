import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { MongoClient } from 'mongodb'
import { ensureMessageStore, MESSAGE_COLLECTION, readDirectSummaries } from '../server/db/messageStore.ts'

// Only an isolated, randomly named local database. Never use the app's URI.
const port = Number(process.env.INBOX_TEST_PORT || 27017)
async function withDatabase(run) {
  const client = new MongoClient(`mongodb://127.0.0.1:${port}`, { serverSelectionTimeoutMS: 3000 })
  await client.connect()
  const db = client.db(`test_inbox_${randomUUID()}`)
  try {
    await run(db, db.collection(MESSAGE_COLLECTION))
  } finally {
    await db.dropDatabase()
    await client.close()
  }
}

test('消息迁移兼容旧数据，重试不覆盖已处理的申请或已读状态', () =>
  withDatabase(async (db, rows) => {
    const createdAt = new Date().toISOString()
    await rows.insertOne({ id: 'same', userLow: 'a', userHigh: 'b', senderId: 'b', body: '你好', createdAt })
    await db.collection('friend_requests').insertOne({
      id: 'same', fromId: 'b', toId: 'a', type: 'paid', amount: 88, escrowed: true,
      finalToId: 'c', referralPath: ['b', 'a', 'c'], status: 'pending', createdAt,
    })
    await db.collection('notifications').insertMany([
      { id: 'same', userId: 'a', type: 'follow', createdAt },
      { id: 'read', userId: 'b', type: 'income', amount: 88, createdAt, readAt: createdAt },
      { id: 'mirror1', userId: 'a', type: 'friend_request', createdAt },
      { id: 'mirror2', userId: 'a', type: 'dm_request', createdAt },
    ])

    await ensureMessageStore(db)
    assert.equal(await rows.countDocuments(), 4)
    const request = await rows.findOne({ kind: 'friend_request' })
    assert.deepEqual(request.referralPath, ['b', 'a', 'c'])
    assert.equal(request.escrowed, true)
    assert.equal((await rows.findOne({ id: 'read' })).readAt, createdAt)
    assert.equal((await rows.findOne({ kind: 'direct' })).body, '你好')
    await rows.updateOne({ kind: 'friend_request', id: 'same' }, { $set: { toId: 'c' } })
    await rows.updateOne({ kind: 'notification', id: 'same' }, { $set: { readAt: createdAt } })

    // Simulate an interruption immediately before the completion marker.
    await db.collection('schema_migrations').deleteOne({ _id: 'typed-inbox-v1' })
    await ensureMessageStore(db)
    await ensureMessageStore(db)
    assert.equal(await rows.countDocuments(), 4)
    assert.equal((await rows.findOne({ kind: 'friend_request' })).toId, 'c')
    assert.equal((await rows.findOne({ kind: 'notification', id: 'same' })).readAt, createdAt)
    assert.equal(await db.collection('notifications').countDocuments(), 4)
    assert.equal((await db.collection('friend_requests').findOne()).toId, 'a')
  }),
)

test('私信统计只读取可见会话，按已读位置计数，支持双向会话和超过一批联系人', () =>
  withDatabase(async (db, rows) => {
    await ensureMessageStore(db)
    const older = '2025-01-01T00:00:00.000Z'
    const newer = '2025-01-02T00:00:00.000Z'
    const left = { kind: 'direct', userLow: 'a', userHigh: 'me', senderId: 'a' }
    const right = { kind: 'direct', userLow: 'me', userHigh: 'z', senderId: 'z' }
    await rows.insertMany([
      { ...left, createdAt: older, body: '已读' },
      { ...left, createdAt: newer, body: '未读' },
      { ...right, createdAt: older, body: '收到' },
      { ...right, createdAt: newer, senderId: 'me', body: '发出' },
      { ...left, userLow: 'b', senderId: 'b', createdAt: newer, body: '不可见' },
      { ...left, kind: 'friend_request', id: 'request', createdAt: newer },
      { ...right, kind: 'notification', userId: 'me', createdAt: newer },
    ])
    const peers = ['a', ...Array.from({ length: 100 }, (_, i) => String(i)), 'z']
    const reads = new Map([['a', older]])
    const list = await readDirectSummaries(db, 'me', peers, reads, false)
    assert.equal(list.size, 2)
    assert.deepEqual(list.get('a'), { lastAt: newer, lastBody: '未读', unread: 1 })
    assert.deepEqual(list.get('z'), { lastAt: newer, lastBody: '发出', unread: 1 })
    const counts = await readDirectSummaries(db, 'me', peers, reads, true)
    assert.equal(counts.size, 2)
    for (const [id, row] of counts) {
      assert.equal(row.unread, list.get(id).unread)
      assert.equal(row.lastBody, '')
    }
  }),
)
