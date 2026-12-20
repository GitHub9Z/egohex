import assert from 'node:assert/strict'
import test from 'node:test'
import {
  INFLUENCE_LEDGER,
  authoritiesByUser,
  backfillInfluence,
  earningsByPost,
  ensureInfluenceLedger,
  postEarningsBreakdown,
  postEarningsOf,
  recordInfluence,
  recordPublishInfluence,
  starDividendOf,
} from '../server/influence/ledger.ts'
import { withDatabase } from './helpers/mongo.mjs'

async function seedUsers(db) {
  await db.collection('users').insertMany([
    { id: 'author', phone: '13800000001', email: 'author@example.com' },
    { id: 'reader', phone: '13800000002' },
    { id: 'alt', phone: '13800000001' },
    { id: 'mail-alt', phone: '13800000009', email: 'author@example.com' },
  ])
}

test('他人互动按动作记分，同一人同一篇同一动作只记一次', () =>
  withDatabase(async (db) => {
    await seedUsers(db)
    const post = { id: 'p1', authorId: 'author' }
    assert.equal(await recordInfluence(db, post, 'reader', 'read'), true)
    assert.equal(await recordInfluence(db, post, 'reader', 'read'), false)
    assert.equal(await recordInfluence(db, post, 'reader', 'like'), true)
    assert.equal(await recordInfluence(db, post, 'reader', 'share'), true)
    assert.equal(await recordInfluence(db, post, 'reader', 'comment'), true)
    assert.equal(await recordInfluence(db, post, 'reader', 'endorse'), true)
    assert.equal(await postEarningsOf(db, 'author'), 1 + 2 + 2 + 3 + 5)
    assert.equal(await postEarningsOf(db, 'reader'), 0)
  }))

test('自己、同手机号或同邮箱的小号互动不产生收益', () =>
  withDatabase(async (db) => {
    await seedUsers(db)
    const post = { id: 'p1', authorId: 'author' }
    for (const actor of ['author', 'alt', 'mail-alt', 'ghost']) {
      assert.equal(await recordInfluence(db, post, actor, 'like'), false, actor)
    }
    assert.equal(await db.collection(INFLUENCE_LEDGER).countDocuments(), 0)
  }))

test('发布博客记一次收益，重复发布同一篇不计', () =>
  withDatabase(async (db) => {
    await seedUsers(db)
    const post = { id: 'p1', authorId: 'author' }
    assert.equal(await recordPublishInfluence(db, post), true)
    assert.equal(await recordPublishInfluence(db, post), false)
    assert.equal(await postEarningsOf(db, 'author'), 5)
  }))

test('博客收益可按行为拆分', () =>
  withDatabase(async (db) => {
    await seedUsers(db)
    const post = { id: 'p1', authorId: 'author' }
    await recordPublishInfluence(db, post)
    await recordInfluence(db, post, 'reader', 'read')
    await recordInfluence(db, post, 'reader', 'like')
    assert.deepEqual(await postEarningsBreakdown(db, 'author'), {
      publish: 5,
      read: 1,
      like: 2,
      share: 0,
      comment: 0,
      endorse: 0,
      total: 8,
    })
  }))

test('并发重复互动只记一次', () =>
  withDatabase(async (db) => {
    await seedUsers(db)
    await ensureInfluenceLedger(db)
    const post = { id: 'p1', authorId: 'author' }
    const results = await Promise.all(Array.from({ length: 5 }, () => recordInfluence(db, post, 'reader', 'like')))
    assert.equal(results.filter(Boolean).length, 1)
    assert.equal(await postEarningsOf(db, 'author'), 2)
  }))

test('历史回算：取消点赞前的记录、已删评论都保留，找人帖不计，重复执行不重复记账', () =>
  withDatabase(async (db) => {
    await seedUsers(db)
    await db.collection('posts').insertMany([
      { id: 'p1', authorId: 'author' },
      { id: 'p2', authorId: 'author', kind: 'find_people' },
    ])
    await db.collection('post_views').insertMany([
      { postId: 'p1', userId: 'reader', viewerKey: 'u:reader', createdAt: '2026-01-02T00:00:00.000Z' },
      { postId: 'p1', userId: null, viewerKey: 'ip:x', createdAt: '2026-01-02T00:00:00.000Z' },
      { postId: 'p2', userId: 'reader', viewerKey: 'u:reader', createdAt: '2026-01-02T00:00:00.000Z' },
    ])
    await db.collection('career_events').insertMany([
      { userId: 'reader', type: 'read', postId: 'p1', createdAt: '2026-01-01T00:00:00.000Z' },
      { userId: 'reader', type: 'like', postId: 'p1', createdAt: '2026-01-01T00:00:00.000Z' },
      { userId: 'reader', type: 'share', postId: 'p1', createdAt: '2026-01-01T00:00:00.000Z' },
      { userId: 'reader', type: 'post', postId: 'p1', createdAt: '2026-01-01T00:00:00.000Z' },
    ])
    await db.collection('post_comments').insertMany([
      { postId: 'p1', authorId: 'reader', deletedAt: '2026-01-03T00:00:00.000Z' },
      { postId: 'p1', authorId: 'author' },
      { postId: 'p1', authorId: 'alt' },
    ])
    await db.collection('post_likes').insertOne({ postId: 'p1', userId: 'bot' })

    assert.equal(await backfillInfluence(db), 4)
    assert.equal(await backfillInfluence(db), 0)
    assert.equal(await postEarningsOf(db, 'author'), 1 + 2 + 2 + 3)
    assert.deepEqual([...(await earningsByPost(db, ['p1', 'p2']))], [['p1', 8]])
    const read = await db.collection(INFLUENCE_LEDGER).findOne({ postId: 'p1', action: 'read' })
    assert.equal(read.createdAt, '2026-01-01T00:00:00.000Z')
  }))

test('回算迁移只执行一次', () =>
  withDatabase(async (db) => {
    await seedUsers(db)
    await db.collection('posts').insertOne({ id: 'p1', authorId: 'author' })
    await db.collection('post_likes').insertOne({ postId: 'p1', userId: 'reader' })
    await ensureInfluenceLedger(db)
    await db.collection('post_endorsements').insertOne({ postId: 'p1', userId: 'reader' })
    await ensureInfluenceLedger(db)
    // 点赞 +2，发布回填 +5；二次 ensure 不重复记账，也不吃后续新背书
    assert.equal(await postEarningsOf(db, 'author'), 7)
  }))

test('Star 分红是话题影响力的 20%，向下取整', () => {
  assert.equal(starDividendOf(0), 0)
  assert.equal(starDividendOf(4), 0)
  assert.equal(starDividendOf(5), 1)
  assert.equal(starDividendOf(137), 27)
})
test('多位作者批量计算宠物进化分数，合并任务与博客，按每个有效话题单独取整', () =>
  withDatabase(async (db) => {
    await db.collection(INFLUENCE_LEDGER).insertMany([
      { authorId: 'a', postId: 'p1', action: 'publish', points: 5 },
      { authorId: 'b', postId: 'p2', action: 'endorse', points: 5 },
      { authorId: 'b', postId: 'p2', action: 'comment', points: 3 },
      { authorId: 'b', postId: 'p3', action: 'comment', points: 3 },
    ])
    await db.collection('career_task_claims').insertMany([{ userId: 'a', reward: 22 }, { userId: 'a', reward: 2 }])
    await db.collection('industry_events').insertMany([
      { id: 'one', starOwnerId: 'a' }, { id: 'two', starOwnerId: 'a' },
      { id: 'old', starOwnerId: 'a', deletedAt: 'yesterday' },
    ])
    await db.collection('event_evidence').insertMany([
      { eventId: 'one', postId: 'p2' }, { eventId: 'two', postId: 'p3' }, { eventId: 'old', postId: 'p1' },
    ])
    const scores = await authoritiesByUser(db, ['a', 'a', 'b', 'empty'])
    assert.deepEqual(Object.fromEntries(scores), { a: 30, b: 11, empty: 0 })
  }))
