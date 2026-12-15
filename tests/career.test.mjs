import assert from 'node:assert/strict'
import test from 'node:test'
import { readScoreRank } from '../server/career/ranking.ts'
import { withDatabase } from './helpers/mongo.mjs'

test('个人报告只统计同行综合分，同分并列，空行业使用原有兜底值', () =>
  withDatabase(async (db) => {
    const scores = db.collection('career_scores')
    await scores.insertMany([
      { industryId: 'a', score: 90, authority: 0 },
      { industryId: 'a', score: 65, authority: 20 },
      { industryId: 'a', score: 65, authority: 99 },
      { industryId: 'b', score: 100, authority: 100 },
    ])
    assert.deepEqual(await readScoreRank(scores, 'a', 65), { rank: 2, percentile: 67, sampleSize: 3 })
    assert.deepEqual(await readScoreRank(scores, 'a', 90), { rank: 1, percentile: 100, sampleSize: 3 })
    assert.deepEqual(await readScoreRank(scores, 'empty', 0), { rank: 1, percentile: 100, sampleSize: 1 })
  }))

test('分数聚合与旧的逐行算法一致，百分位最小为 1', () =>
  withDatabase(async (db) => {
    const scores = db.collection('career_scores')
    await scores.createIndex({ industryId: 1, score: -1 })
    const values = Array.from({ length: 2001 }, (_, i) => (i * 37) % 1000)
    await scores.insertMany(values.map((score) => ({ industryId: 'a', score })))
    for (const score of [0, 1, 101, 102.5, 499, 538, 900, 998, 999]) {
      const higher = values.filter((v) => v > score).length
      assert.deepEqual(await readScoreRank(scores, 'a', score), {
        rank: higher + 1,
        percentile: Math.max(1, Math.round(((values.length - higher) / values.length) * 100)),
        sampleSize: values.length,
      })
    }
  }))
