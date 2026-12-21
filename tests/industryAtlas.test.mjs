import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { loadServerModules } from '../scripts/load-server-modules.mjs'
import { withDatabase } from './helpers/mongo.mjs'

const mongo = 'data:text/javascript,' + encodeURIComponent(`
  let db
  export const useDb = value => { db = value }
  export const getDb = async () => db
  export const mongoEnabled = () => true
`)
const hooks = loadServerModules(new Map([['@server/db/mongo', mongo]]))
const { useDb } = await import(mongo)
const { INDUSTRIES } = await import('../src/data/industryTaxonomy.ts')
const { atlasIndustries, atlasGoal, atlasSets, featuredPins } = await import('../src/lib/industryAtlas.ts')
const { industrySymbols } = await import('../src/components/home/industrySymbols.ts')
const { loadIndustryAtlas } = await import('../server/network/industryAtlas.ts')
const { listPublicDiscoverablePeople } = await import('../server/network/publicDirectory.ts')
const { connectUsers, disconnectUsers } = await import('../server/network/repository.ts')
hooks.deregister()

test('图鉴覆盖行业树的所有叶子，短名唯一，父级不占格', () => {
  const parents = new Set(INDUSTRIES.map(i => i.parentId))
  const leaves = INDUSTRIES.filter(i => !parents.has(i.id))
  assert.deepEqual(atlasIndustries.map(i => i.industryId), leaves.map(i => i.id))
  const labels = leaves.map(i => industrySymbols[i.id]?.[0])
  assert.ok(labels.every(s => s && s.length <= 4))
  assert.equal(new Set(labels).size, leaves.length)
})

test('叶子行业、胸针图标和组合目标使用相同的行业 ID', () => {
  const ids = atlasIndustries.map(item => item.industryId)
  const pinArt = readFileSync('src/components/home/PinArt.tsx', 'utf8')
  const iconIds = [...pinArt.matchAll(/<symbol id="ehi-([^"]+)"/g)].map(match => match[1])
  assert.deepEqual(iconIds.sort(), ids.sort())
  for (const set of atlasSets) {
    assert.equal(new Set(set.ids).size, 3)
    assert.ok(set.ids.every(id => ids.includes(id)))
  }
})

test('优先展示即将完成的组合，新集齐的组合只在首次回访时显示', () => {
  const have = ['food', 'web-frontend', 'design']
  assert.equal(atlasGoal([], []), undefined)
  assert.equal(atlasGoal(['telecom'], []), undefined)
  assert.deepEqual(atlasGoal(have, []).missing, ['web-backend'])
  const done = [...have, 'web-backend']
  assert.deepEqual(atlasGoal(done, ['web-backend']).missing, [])
  assert.equal(atlasGoal(done, []).zh, '城市漫游')
})

test('最多展示三枚已解锁胸针，主动收回后不会自动填满', () => {
  const have = ['design', 'pet', 'gaming', 'ai-agent', 'legal']
  assert.deepEqual(featuredPins(have, null), ['ai-agent', 'pet', 'design'])
  assert.deepEqual(featuredPins(have, ['design', 'design', 'web-backend', 'pet']), ['design', 'pet'])
  assert.deepEqual(featuredPins(have, []), [])
  assert.deepEqual(featuredPins([], have), [])
})

test('图鉴只返回有效一度好友的叶子行业，好友改行、双向屏蔽和解除关系会更新图鉴', () =>
  withDatabase(async db => {
    useDb(db)
    const cards = [
      ['owner', 'banking'], ['a', 'ai-agent'], ['b', 'ai-agent'], ['second', 'design'],
      ['parent', 'ai'], ['missing'], ['unknown', 'invalid'], ['public', 'pet'], ['removed', 'gaming'],
      ['blocked', 'legal'], ['blocks-me', 'media'], ['fake', 'insurance'],
    ]
    for (const [userId, industryId] of cards) {
      await db.collection('users').insertOne({ id: userId, ...(userId === 'removed' && { deactivatedAt: '2026-01-01' }) })
      await db.collection('user_cards').insertOne({
        userId, displayName: userId, ...(industryId && { industryId }),
        ...(userId === 'public' && { isPublicAccount: true }),
        ...(userId === 'fake' && { syntheticSearchFingerprint: 'demo' }),
      })
      if (!['owner', 'second', 'public'].includes(userId)) await connectUsers('owner', userId)
    }
    await connectUsers('a', 'second')
    await db.collection('user_blocks').insertMany([
      { blockerId: 'owner', blockedId: 'blocked' }, { blockerId: 'blocks-me', blockedId: 'owner' },
    ])
    const load = () => loadIndustryAtlas('owner')
    const data = await load()
    assert.deepEqual(data.unlocked, ['ai-agent'])
    assert.deepEqual(data.people.map(p => p.id), ['a', 'b'])
    const summary = await loadIndustryAtlas('owner', true)
    assert.deepEqual(summary, { ...data, people: [] })
    assert.deepEqual((await loadIndustryAtlas('public')).unlocked, [])
    const directory = await listPublicDiscoverablePeople(null)
    assert.equal(directory.length, 1)
    assert.ok(!('industryId' in directory[0]))
    const progress = async () => (await load()).unlocked
    assert.deepEqual(await progress(), ['ai-agent'])
    await db.collection('user_cards').updateOne({ userId: 'b' }, { $set: { industryId: 'hospital' } })
    assert.deepEqual(await progress(), ['ai-agent', 'hospital'])
    await disconnectUsers('owner', 'a')
    assert.deepEqual(await progress(), ['hospital'])
    await disconnectUsers('owner', 'b')
    assert.deepEqual(await progress(), [])
  }))
