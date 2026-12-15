import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizePhone, maskPhone } from '../server/auth/phone.ts'
import { bioFirstLine } from '../src/lib/bioDisplay.ts'
import { AGENT_BRANDS, isAgentSource } from '../src/lib/agentBrand.ts'
import { parseFindIntentLocal } from '../src/lib/findIntent.ts'
import { extractSharedUrl, sharedPlatform } from '../src/lib/sharedLink.ts'
import { inferIndustry, industryPath, replacementForIndustry } from '../src/data/industryTaxonomy.ts'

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

test('猜词相似度与提示分档', async () => {
  const { scoreGuess, guessHint, cosine } = await import('../server/games/score.ts')
  assert.equal(scoreGuess('火锅', '火锅'), 100)
  assert.equal(scoreGuess('火锅', '火'), 50)
  assert.equal(scoreGuess('火锅', '火车'), 50)
  assert.ok(scoreGuess('火锅', '月亮', [[1, 0], [0, 1]]) <= 50)
  assert.ok(cosine([1, 0], [1, 0]) === 1)
  assert.equal(guessHint(100), '就是它了')
  assert.equal(guessHint(10), '差得比较远')
})


test('第三方分享链接识别', () => {
  const xhs = extractSharedUrl('看看这条笔记 https://xhslink.com/a/abc123，好物分享')
  assert.equal(xhs, 'https://xhslink.com/a/abc123')
  assert.equal(sharedPlatform(xhs), '小红书')
  assert.equal(sharedPlatform('https://v.douyin.com/abc/'), '抖音')
  assert.equal(sharedPlatform('https://b23.tv/xyz'), 'B站')
  assert.equal(sharedPlatform('https://example.com/a'), null)
  assert.equal(extractSharedUrl('没有链接'), null)
})


test('细分行业识别与 AI 替代比例', () => {
  const ai = inferIndustry({ role: 'AI Agent 产品经理', bio: '做 RAG 和企业知识库', tags: ['Agent', '企业服务'] })
  assert.equal(ai.id, 'ai-agent')
  assert.ok(ai.confidence > 0.7)
  assert.deepEqual(industryPath(ai.id).slice(-2), ['大模型应用', 'AI Agent'])
  assert.ok(replacementForIndustry(ai.id, '产品经理') > 40)
  assert.equal(inferIndustry({ role: '幼儿园老师', bio: '儿童教育' }).id, 'education')
  assert.equal(inferIndustry({ role: 'Trip Frontend Engineer', bio: 'React / TypeScript / Web' }).id, 'web-frontend')
})

test('登录输入支持带区号、空格、分隔符及全角数字的手机号', async () => {
  const { mobileDigits, formatMobile, isMainlandMobile } = await import('../src/lib/phoneInput.ts')
  for (const raw of ['+86 138 0000 0000', '0086-138-0000-0000', '１３８００００００００', '13800000000']) {
    const digits = mobileDigits(raw)
    assert.equal(digits, '13800000000')
    assert.equal(formatMobile(digits), '138 0000 0000')
    assert.ok(isMainlandMobile(digits))
    assert.equal(digits, normalizePhone(digits))
  }
  for (const raw of ['', '12800000000', '138000', '138000000001']) {
    assert.equal(isMainlandMobile(mobileDigits(raw)), false)
  }
})

test('短信验证码粘贴保留前导零，支持分组和全角数字', async () => {
  const { smsDigits } = await import('../src/lib/phoneInput.ts')
  assert.equal(smsDigits('０１２ ３４５'), '012345')
  assert.equal(smsDigits('验证码 023-456'), '023456')
  assert.equal(smsDigits('123456789'), '123456')
  assert.equal(smsDigits('abc'), '')
})

test('验证码六格点按定位到已有数字，空格和边界不越界', async () => {
  const { smsDigitIndex } = await import('../src/lib/phoneInput.ts')
  for (let i = 0; i < 6; i++) {
    assert.equal(smsDigitIndex(i * 56 + 28, 336, 6), i)
  }
  assert.equal(smsDigitIndex(320, 336, 0), 0)
  assert.equal(smsDigitIndex(320, 336, 2), 2)
  assert.equal(smsDigitIndex(-1, 336, 6), 0)
  assert.equal(smsDigitIndex(336, 336, 6), 5)
})

test('关闭安装提示后到下月同一时间才恢复，短月取月底', async () => {
  const { nextInstallHintAt } = await import('../src/lib/pwa/installHint.ts')
  for (const [from, to] of [
    [new Date(2026, 11, 15, 16, 30), new Date(2027, 0, 15, 16, 30)],
    [new Date(2026, 0, 31, 8), new Date(2026, 1, 28, 8)],
    [new Date(2028, 0, 31, 8), new Date(2028, 1, 29, 8)],
    [new Date(2026, 2, 31, 8), new Date(2026, 3, 30, 8)],
  ]) {
    assert.equal(nextInstallHintAt(from.getTime()), to.getTime())
  }
})

test('浏览器拒绝会话存储时，页面跳转仍可传递并消费一次性标记', async () => {
  const { createUiSession } = await import('../src/lib/uiSession.ts')
  const session = createUiSession(() => { throw new Error('Storage unavailable') })
  assert.equal(session.getItem('open'), null)
  session.setItem('open', '1')
  assert.equal(session.getItem('open'), '1')
  session.removeItem('open')
  assert.equal(session.getItem('open'), null)
})

test('存储空间不足时，新的页面状态和已删除标记不会被旧值覆盖', async () => {
  const { createUiSession } = await import('../src/lib/uiSession.ts')
  const reject = () => { throw new Error('Storage full') }
  const session = createUiSession(() => ({ getItem: () => 'old', setItem: reject, removeItem: reject }))
  assert.equal(session.getItem('open'), 'old')
  session.setItem('open', 'new')
  assert.equal(session.getItem('open'), 'new')
  session.removeItem('open')
  assert.equal(session.getItem('open'), null)
})

test('底栏仅在一级页面出现，编辑与切换账号保留返回入口', async () => {
  const { isH5TabRoute } = await import('../src/lib/h5Nav.ts')
  for (const path of ['/app', '/messages', '/network', '/feed', '/me']) assert.ok(isH5TabRoute(path))
  for (const path of ['/', '/me/edit', '/me/accounts', '/requests']) assert.equal(isH5TabRoute(path), false)
})

test('找人范围区分直接好友、间接人脉和公开账号', async () => {
  const { inSearchScope } = await import('../src/lib/searchScope.ts')
  const people = [{ degree: 1 }, { degree: 2 }, { degree: 3 }, {}]
  assert.deepEqual(people.filter((p) => inSearchScope(p, 1)), people.slice(0, 1))
  assert.deepEqual(people.filter((p) => inSearchScope(p, 2)), people.slice(0, 2))
  assert.deepEqual(people.filter((p) => inSearchScope(p, 3)), people)
})

test('私信轮询保留待发送消息，数据不变时不触发重复滚动', async () => {
  const { mergeThreadMessages } = await import('../src/lib/dmTimeline.ts')
  const first = { id: '1', senderId: 'a', body: '你好', createdAt: '2026-08-01T12:00:00Z' }
  const pending = { ...first, id: 'opt-2', senderId: 'b', createdAt: '2026-08-01T12:02:00Z' }
  const next = { ...first, id: '3', createdAt: '2026-08-01T12:03:00Z' }
  const current = [first]
  assert.equal(mergeThreadMessages([{ ...first }], current), current)
  assert.deepEqual(mergeThreadMessages([first, next], [first, pending]), [first, pending, next])
  assert.equal(mergeThreadMessages([{ ...first, body: '更新' }], current)[0].body, '更新')
})
