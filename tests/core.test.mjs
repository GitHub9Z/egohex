import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizePhone, maskPhone } from '../server/auth/phone.ts'
import { bioFirstLine } from '../src/lib/bioDisplay.ts'
import { AGENT_BRANDS, isAgentSource } from '../src/lib/agentBrand.ts'
import { parseFindIntentLocal } from '../src/lib/findIntent.ts'

test('手机号归一化与脱敏', () => {
  assert.equal(normalizePhone('+86 135-6666-6981'), '13566666981')
  assert.equal(normalizePhone('13566666981'), '13566666981')
  assert.equal(normalizePhone('123'), null)
  assert.equal(maskPhone('13566666981'), '135****6981')
})

test('简介多行只保留第一行', () => {
  assert.equal(bioFirstLine('第一行\n第二行'), '第一行')
  assert.equal(bioFirstLine('第一行<br>第二行'), '第一行')
  assert.equal(bioFirstLine('<p>第一行</p><p>第二行</p>'), '第一行')
  assert.equal(bioFirstLine('只有一行'), '只有一行')
})

test('AI 来源枚举齐全且可校验', () => {
  for (const source of ['WORKBUDDY', 'DOUBAO', 'CLAUDE_CODE', 'CHATGPT', 'CURSOR']) {
    assert.ok(isAgentSource(source))
    assert.ok(AGENT_BRANDS[source].label)
  }
  assert.equal(isAgentSource('UNKNOWN'), false)
})

test('银行类查询会做同义词扩展', () => {
  const intent = parseFindIntentLocal('帮我找农行的对公客户经理')
  const all = [...intent.tags, ...intent.keywords, ...intent.occupations].join(' ')
  assert.match(all, /农行|农业银行|对公|银行/)
  assert.equal(intent.maxDegree, 3)
})
