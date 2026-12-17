import assert from 'node:assert/strict'
import test from 'node:test'
import { readAuthorityRank } from '../server/career/ranking.ts'
import { withDatabase } from './helpers/mongo.mjs'

test('个人报告只按同行影响力排名，同分并列，空行业使用原有兜底值', () =>
  withDatabase(async (db) => {
    const scores = db.collection('career_scores')
    await scores.insertMany([
      { industryId: 'a', authority: 90, score: 0 },
      { industryId: 'a', authority: 65, score: 20 },
      { industryId: 'a', authority: 65, score: 99 },
      { industryId: 'b', authority: 100, score: 100 },
    ])
    assert.deepEqual(await readAuthorityRank(scores, 'a', 65), { rank: 2, percentile: 67, sampleSize: 3 })
    assert.deepEqual(await readAuthorityRank(scores, 'a', 90), { rank: 1, percentile: 100, sampleSize: 3 })
    assert.deepEqual(await readAuthorityRank(scores, 'empty', 0), { rank: 1, percentile: 100, sampleSize: 1 })
  }))

test('影响力聚合与逐行算法一致，百分位最小为 1', () =>
  withDatabase(async (db) => {
    const scores = db.collection('career_scores')
    await scores.createIndex({ industryId: 1, authority: -1 })
    const values = Array.from({ length: 2001 }, (_, i) => (i * 37) % 1000)
    await scores.insertMany(values.map((authority) => ({ industryId: 'a', authority })))
    for (const authority of [0, 1, 101, 102.5, 499, 538, 900, 998, 999]) {
      const higher = values.filter((v) => v > authority).length
      assert.deepEqual(await readAuthorityRank(scores, 'a', authority), {
        rank: higher + 1,
        percentile: Math.max(1, Math.round(((values.length - higher) / values.length) * 100)),
        sampleSize: values.length,
      })
    }
  }))
