import assert from 'node:assert/strict'
import test from 'node:test'
import { countLikes, toggleLike } from '../server/social/posts/commentLikes.ts'
import { withDatabase } from './helpers/mongo.mjs'

test('新库无需额外索引即可点赞、取消和再次点赞', () =>
  withDatabase(async (db) => {
    const likes = db.collection('comment_likes')
    assert.equal(await toggleLike(likes, 'a', 'one'), true)
    assert.equal(await countLikes(likes, 'a'), 1)
    assert.equal(await toggleLike(likes, 'a', 'one'), false)
    assert.equal(await countLikes(likes, 'a'), 0)
    assert.equal(await toggleLike(likes, 'a', 'one'), true)
    assert.equal(await countLikes(likes, 'a'), 1)
  }))

test('旧库重复记录按点赞人数计算，取消不影响其他用户和评论', () =>
  withDatabase(async (db) => {
    const likes = db.collection('comment_likes')
    await likes.insertMany(['one', 'one', 'two', 'two'].map((userId) => ({ commentId: 'a', userId })))
    await likes.insertOne({ commentId: 'b', userId: 'one' })
    assert.equal(await countLikes(likes, 'a'), 2)
    assert.equal(await toggleLike(likes, 'a', 'one'), false)
    assert.equal(await countLikes(likes, 'a'), 1)
    assert.equal(await countLikes(likes, 'b'), 1)
    assert.equal(await likes.countDocuments({ userId: 'two' }), 2)
    assert.equal(await toggleLike(likes, 'a', 'one'), true)
    assert.equal(await countLikes(likes, 'a'), 2)
  }))

test('同一个用户并发点两次后状态复原，兼容已有唯一索引', () =>
  withDatabase(async (db) => {
    const likes = db.collection('comment_likes')
    await likes.createIndex({ commentId: 1, userId: 1 }, { unique: true })
    for (const initial of [false, true]) {
      if (initial) await toggleLike(likes, 'a', 'one')
      await Promise.all([toggleLike(likes, 'a', 'one'), toggleLike(likes, 'a', 'one')])
      assert.equal(await countLikes(likes, 'a'), Number(initial))
    }
  }))
