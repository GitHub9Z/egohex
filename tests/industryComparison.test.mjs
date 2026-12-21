import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../scripts/load-server-modules.mjs'

const hooks = loadServerModules()
const { INDUSTRIES, industryBaselineMonths, industryPath } = await import('../src/data/industryTaxonomy.ts')
const { industryWage } = await import('../src/data/industryWages.ts')
const { comparisonRows, groupIndustryPoints, duration, annualWan } = await import(
  '../src/components/career/industryComparisonData.ts'
)
hooks.deregister()

const records = INDUSTRIES.map(({ id, parentId, name }, order) => ({
  industryId: id,
  name,
  parentId,
  order,
  path: industryPath(id),
  months: industryBaselineMonths(id),
  isMine: false,
}))

test('所有行业都映射到国家统计局表 2 的门类或已标注的全国合计', () => {
  const rows = comparisonRows(records)
  assert.equal(rows.length, INDUSTRIES.length)
  assert.equal(new Set(rows.map((r) => r.sector)).size, 20)
  assert.ok(rows.every((r) => r.annual >= 40000 && r.annual <= 280000 && r.months > 0 && r.months <= 120))
  assert.equal(industryWage('ai-agent').annual, 248752)
  assert.equal(industryWage('ecommerce').annual, 135749)
  assert.equal(industryWage('pharma').sector, '制造业')
  assert.equal(industryWage('coal').sector, '采矿业')
  assert.equal(industryWage('other').annual, 129441)
  assert.equal(industryWage('invalid'), null)
})

test('散点保留行业事件调整后的月份，同薪同寿命合并且仍能选中每一项', () => {
  const examples = ['web-frontend', 'web-backend', 'fullstack', 'banking'].map((id, i) => ({
    ...records.find((r) => r.industryId === id),
    months: i === 2 ? 47 : 48,
  }))
  const rows = comparisonRows(examples)
  const points = groupIndustryPoints(rows)
  assert.deepEqual(
    points.map((p) => p.rows.length),
    [2, 1, 1],
  )
  assert.equal(points[1].months, 47)
  assert.deepEqual(
    points.flatMap((p) => p.rows),
    rows,
  )
  assert.equal(annualWan(points[0].annual), '24.88')
  assert.equal(duration(1), '1个月')
  assert.equal(duration(47), '3年11个月')
  assert.equal(duration(120), '10年')
})
