import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { GET as blogHome } from '../app/route.ts'
import { normalizeDraft } from '../server/automation/markdown.ts'
import { normalizePhone, maskPhone } from '../server/auth/phone.ts'
import { bioFirstLine } from '../src/lib/bioDisplay.ts'
import { AGENT_BRANDS, isAgentSource } from '../src/lib/agentBrand.ts'
import { parseFindIntentLocal } from '../src/lib/findIntent.ts'
import { extractSharedUrl, sharedPlatform } from '../src/lib/sharedLink.ts'
import { INDUSTRIES, eventImpactForViewer, industriesPeerScope, industriesRelated, industryBaselineMonths, industryNode, industryPath, industryRollupWeight, industrySubtreeIds, replacementForIndustry } from '../src/data/industryTaxonomy.ts'
import { INDUSTRY_EXPOSURE } from '../src/data/industryExposureSnapshot.js'

test('根路径只返回独立的个人博客简介，与 Nginx 静态页一致', async () => {
  const response = await blogHome(new Request('https://example.org/'))
  assert.match(response.headers.get('content-type'), /^text\/html/)
  const html = await response.text()
  assert.equal(html, await readFile('public/landing.html', 'utf8'))
  assert.match(html, /<title>Egohex 的个人博客<\/title>/)
  assert.match(html, /property="og:title" content="Egohex 的个人博客"/)
  assert.doesNotMatch(html, /人脉|职业网络|行业影响力|职业续航|熟人引荐|manifest.webmanifest|\/_next\/|\/api\//)
  const links = [...html.matchAll(/<a\s[^>]*href="([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(links, ['mailto:hello@egohex.com'])
})

test('旧私信链接保留对方 ID，普通参数仍显示博客', async () => {
  const visit = query => blogHome(new Request('https://example.org/?' + query))
  const redirect = await visit('hub=messages&peer=a%26b')
  assert.equal(redirect.status, 302)
  assert.equal(redirect.headers.get('location'), '/messages?peer=a%26b')
  assert.equal((await visit('hub=messages')).headers.get('location'), '/messages')
  assert.equal((await visit('ref=reader')).status, 200)
})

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

test('正文 URL 提取保留路径中的英文逗号', async () => {
  const { extractHttpUrls, cleanHttpUrl, linkCardUrlTruncated } = await import('../src/lib/httpUrls.ts')
  const east = 'https://finance.eastmoney.com/news/1352,202612173958262556.html'
  assert.equal(extractHttpUrls(`来源 ${east}\n下一行`)[0], east)
  assert.equal(cleanHttpUrl(`${east}。`), east)
  assert.equal(cleanHttpUrl(`https://example.com/a）`), 'https://example.com/a')
  assert.equal(
    linkCardUrlTruncated(east, 'https://finance.eastmoney.com/news/1352'),
    true,
  )
  assert.equal(linkCardUrlTruncated(east, east), false)
})


test('细分行业路径与 AI 替代比例', () => {
  assert.ok(industryNode('ai-agent'))
  assert.deepEqual(industryPath('ai-agent').slice(-2), ['大模型应用', 'AI Agent'])
  assert.ok(replacementForIndustry('ai-agent', '产品经理') > 40)
  assert.equal(industryNode('preschool')?.name, '学前教育')
  assert.equal(industryNode('web-frontend')?.name, '前端开发')
  assert.equal(industryNode('qa-testing')?.name, '软件测试')
  assert.ok(industryNode('mental-health'))
  assert.ok(industryNode('sports'))
  assert.ok(industryNode('express'))
  assert.ok(industryNode('civil-service'))
})

test('行业子树上卷包含自身与子孙', () => {
  const software = industrySubtreeIds('software')
  assert.ok(software.includes('software'))
  assert.ok(software.includes('web-frontend'))
  assert.ok(software.includes('devops'))
  assert.deepEqual(industrySubtreeIds('web-frontend'), ['web-frontend'])
  assert.deepEqual(industrySubtreeIds('missing'), [])
  assert.ok(industrySubtreeIds('tech').includes('ai-coding'))
})

test('子孙事件上卷到父行业寿命时按深度递减', () => {
  assert.equal(industryRollupWeight('tech', 'tech'), 1)
  assert.ok(Math.abs(industryRollupWeight('tech', 'software') - 0.15) < 1e-9)
  assert.ok(Math.abs(industryRollupWeight('tech', 'web-frontend') - 0.0225) < 1e-9)
  assert.equal(industryRollupWeight('banking', 'web-frontend'), 0)
})

test('行业血缘相关判定', () => {
  assert.equal(industriesRelated('web-frontend', 'software'), true)
  assert.equal(industriesRelated('banking', 'media'), false)
  assert.equal(industriesRelated('property-dev', 'realestate'), true)
  assert.equal(industriesRelated('web-frontend', 'web-backend'), false)
  assert.equal(industriesPeerScope('web-frontend', 'web-backend'), true)
  assert.equal(industriesPeerScope('web-frontend', 'banking'), false)
})

test('行业抽屉搜索按名称、关键词和职位命中', async () => {
  const { searchIndustries } = await import('../src/components/career/industrySearch.ts')
  const options = INDUSTRIES.map((node, order) => ({ industryId: node.id, name: node.name, path: industryPath(node.id), order }))
  const keywordsOf = (id) => INDUSTRIES.find((node) => node.id === id)?.keywords ?? []
  const first = (q) => searchIndustries(q, options, keywordsOf)[0]
  assert.equal(first('半导体').option.industryId, 'semiconductor')
  assert.equal(first('公务员').option.industryId, 'civil-service')
  assert.equal(first('公务员').keyword, '公务员')
  assert.equal(first('携程').option.industryId, 'tourism')
  assert.equal(first('前端工程师').option.industryId, 'web-frontend')
  assert.equal(first('React').option.industryId, 'web-frontend')
  assert.equal(first('金融 AI').option.industryId, 'ai-finance')
  assert.deepEqual(searchIndustries('  ', options, keywordsOf), [])
  assert.deepEqual(searchIndustries('完全不存在的行业xyz', options, keywordsOf), [])
})

test('行业搜索融合语义结果：名称命中置顶，两路都命中优先', async () => {
  const { fuseIndustryHits, searchIndustries } = await import('../src/components/career/industrySearch.ts')
  const options = INDUSTRIES.map((node, order) => ({ industryId: node.id, name: node.name, path: industryPath(node.id), order }))
  const byId = new Map(options.map((option) => [option.industryId, option]))
  const keywordsOf = (id) => byId.has(id) ? INDUSTRIES.find((node) => node.id === id).keywords : []
  const ids = (hits) => hits.map((hit) => hit.option.industryId)
  const lookup = (id) => byId.get(id)
  assert.deepEqual(ids(fuseIndustryHits(searchIndustries('帮人打官司', options, keywordsOf), ['legal', 'ai-legal', 'nope'], lookup)), ['legal', 'ai-legal'])
  assert.equal(ids(fuseIndustryHits(searchIndustries('半导体', options, keywordsOf), ['electronics', 'semiconductor'], lookup))[0], 'semiconductor')
  const both = fuseIndustryHits(searchIndustries('律师', options, keywordsOf), ['consulting', 'legal'], lookup)
  assert.ok(ids(both).indexOf('legal') < ids(both).indexOf('consulting'))
})

test('行业树覆盖国标全部门类与大类，且每个行业都有 AIOE 基础率', () => {
  const ids = new Set(INDUSTRIES.map((node) => node.id))
  assert.equal(ids.size, INDUSTRIES.length)
  for (const node of INDUSTRIES) {
    if (node.parentId) assert.ok(ids.has(node.parentId), `${node.id} 的父级不存在`)
    assert.ok(INDUSTRY_EXPOSURE[node.id], `${node.id} 缺少 AIOE 基础率`)
  }
  const codes = new Set(INDUSTRIES.flatMap((node) => node.gb ?? []))
  for (const letter of 'ABCDEFGHIJKLMNOPQRST') assert.ok(codes.has(letter), `缺少门类 ${letter}`)
  for (let i = 1; i <= 97; i++) {
    const code = String(i).padStart(2, '0')
    assert.ok(codes.has(code), `缺少大类 ${code}`)
  }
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
  for (const path of ['/', '/me/edit', '/me/accounts', '/me/pet', '/me/atlas', '/requests']) assert.equal(isH5TabRoute(path), false)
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

test('父行业上卷按子行业百分比再衰减', () => {
  assert.equal(eventImpactForViewer('tech', 'tech', -3), -3)
  const childBase = industryBaselineMonths('embodied')
  const parentBase = industryBaselineMonths('tech')
  const expected = parentBase * (-3 / childBase) * 0.0225
  assert.ok(childBase > 0 && parentBase > 0)
  assert.ok(Math.abs(eventImpactForViewer('tech', 'embodied', -3) - expected) < 1e-9)
})

test('链接卡片不把 Markdown/HTML 图片地址当成正文占位', async () => {
  const { cardUrlIndex, isMediaUrlContext } = await import('../src/lib/linkCardText.ts')
  const url = 'https://example.com/cover.png'
  assert.equal(isMediaUrlContext(`![cover](${url})`, 9), true)
  assert.equal(isMediaUrlContext(`<img src="${url}">`, 10), true)
  assert.equal(isMediaUrlContext(`看这个 ${url}`, 4), false)
  assert.equal(cardUrlIndex(`![cover](${url})`, url), -1)
  assert.equal(cardUrlIndex(`看这个 ${url}`, url), 4)
  assert.equal(cardUrlIndex(`![x](${url})\n${url}`, url), `![x](${url})\n`.length)
})

test('LLM JSON 原文可去掉 fence 再解析', async () => {
  const { extractJsonObjectText, parseLlmJsonObject } = await import('../src/lib/parseLlmJson.ts')
  assert.equal(extractJsonObjectText('```json\n{"a":1}\n```'), '{"a":1}')
  assert.deepEqual(parseLlmJsonObject('废话 {"ok":true,"n":2} 结尾'), { ok: true, n: 2 })
})

test('发帖行业向量多选：只留叶子，保留接近榜首的多行业', async () => {
  const { isLeafIndustry, pickIndustryHits } = await import('../src/data/industryTaxonomy.ts')
  assert.equal(isLeafIndustry('web-frontend'), true)
  assert.equal(isLeafIndustry('software'), false)
  assert.equal(isLeafIndustry('tech'), false)

  const multi = pickIndustryHits([
    { id: 'banking', similarity: 0.72 },
    { id: 'web-frontend', similarity: 0.69 },
    { id: 'preschool', similarity: 0.4 },
  ])
  assert.deepEqual(multi.map((r) => r.id), ['banking', 'web-frontend'])

  const ignoreParent = pickIndustryHits([
    { id: 'software', similarity: 0.9 },
    { id: 'web-frontend', similarity: 0.68 },
    { id: 'banking', similarity: 0.67 },
  ])
  assert.deepEqual(ignoreParent.map((r) => r.id).sort(), ['banking', 'web-frontend'].sort())
  assert.ok(!ignoreParent.some((r) => r.id === 'software'))

  const parentOnly = pickIndustryHits([{ id: 'software', similarity: 0.9 }, { id: 'tech', similarity: 0.88 }])
  assert.deepEqual(parentOnly, [])

  const none = pickIndustryHits([{ id: 'other', similarity: 0.9 }, { id: 'banking', similarity: 0.3 }])
  assert.deepEqual(none, [])
})

test('定时任务保留一个 Markdown 一级标题，每个可信来源只占一行', () => {
  const url = 'https://example.org/path?x=1&y=2'
  const second = 'https://example.org/entry_(notes)'
  for (const line of ['（来源：' + url + '）', '(' + url + ')', '- 来源：(' + url + ')',
    '[原文](' + url + ')。', '**' + url + '**', '<' + url + '>', '查看原文：' + url]) {
    const draft = normalizeDraft(['## **新闻**', '# 新闻', '主文', line, url, '第二段', '[' + second + ']',
      'https://untrusted.example.org'].join('\n'), new Set([url, second]))
    assert.deepEqual(draft, { title: '新闻', urls: [url, second],
      body: ['# 新闻','主文',url,'第二段',second].join('\n\n') })
  }
})

test('定时任务不发布无可信来源、无正文、超长或标题混入网址的稿件', () => {
  const url = 'https://example.org/a'
  for (const body of ['标题\n正文\n' + url + '/untrusted', '标题\n' + url, url + '\n正文\n' + url,
    '标题\n' + '字'.repeat(901) + '\n' + url]) assert.equal(normalizeDraft(body, new Set([url])), null)
})

test('联合创始人旧预设使用新配色，普通身份与自定义配色保持不变', async () => {
  const { badgeAppearance, isFounderBadge, USER_BADGE_PRESETS } = await import('../src/types/userBadge.ts')
  const purple = { id: 'a', text: '联合创始人', color: '#5B21B6', background: '#ede9fe', border: '#8b5cf6' }
  const founder = USER_BADGE_PRESETS.find(b => b.text === purple.text)
  const legacy = [
    ['VIP', '#825018', '#fff3d8', '#eedbb0'], ['官方', '#265e9a', '#eaf3ff', '#d2e4f6'],
    ['早期用户', '#20694e', '#e5f4ec', '#cde8da'], ['顾问', '#614d8a', '#f1edfa', '#e3daf3'],
    ['VIP', '#92400e', '#fef3c7', '#f59e0b'], ['官方', '#1d4ed8', '#dbeafe', '#3b82f6'],
    ['早期用户', '#065f46', '#d1fae5', '#10b981'], ['顾问', '#9f1239', '#ffe4e6', '#fb7185'],
  ]
  for (const [text, color, background, border] of legacy) {
    const original = { id: 'x', text, color, background, border }
    const preset = USER_BADGE_PRESETS.find(b => b.text === text)
    assert.deepEqual(badgeAppearance(original), { id: 'x', ...preset })
    assert.equal(badgeAppearance({ ...original, color: '#abcdef' }).color, '#abcdef')
    assert.notEqual(preset.border, border)
  }
  assert.ok(isFounderBadge(purple.text))
  assert.ok(isFounderBadge('Co-Founder'))
  assert.ok(!isFounderBadge('联合创始人助理'))
  assert.deepEqual(badgeAppearance(purple), { id: 'a', ...founder })
  assert.equal(badgeAppearance({ ...purple, border: undefined }).color, founder.color)
  assert.equal(purple.color, '#5B21B6')
  for (const patch of [{ text: '顾问' }, { background: '#aaa' }, { border: '#acf' }, { color: '#123456' }]) {
    const custom = { ...purple, ...patch }
    assert.equal(badgeAppearance(custom), custom)
  }
})

test('自动行业标签没有三项上限，保留同父叶子、排除弱匹配，单选名片仍只取一项', async () => {
  const { pickIndustryHits } = await import('../src/data/industryTaxonomy.ts')
  const rows = [
    ['hospital',.61],['hospital',.67],['medical-device',.66],['banking',.65],
    ['web-frontend',.63],['web-backend',.60],['insurance',.59],['ai-medical',NaN],
    ['other',.99],['software',.98],
  ].map(([id,similarity])=>({id,similarity}))
  assert.deepEqual(pickIndustryHits(rows).map(r=>r.id),['hospital','medical-device','banking','web-frontend','web-backend'])
  assert.deepEqual(pickIndustryHits(rows,{max:1}),[{id:'hospital',similarity:.67}])
  assert.deepEqual(pickIndustryHits([{id:'hospital',similarity:.459}]),[])
})

test('找人多轮追问只延续用户条件，覆盖、扩展和撤销条件后可重放', async () => {
  const { resolveConditions, matchesConditions, userSearchHistory } = await import('../server/findPeople/conditions.ts')
  const user = text => ({ role: 'user', text })
  const history = userSearchHistory([
    user('帮我找上海做医疗 AI 的产品经理'),
    {role:'assistant',text:'无结果，改成杭州律师'},
    null, {role:'user',text:12}, user('只看朋友的朋友'),
  ])
  assert.equal(history.length, 2)
  let result = resolveConditions('再加上会 Python', history)
  const next = query => (result = resolveConditions(query, [user(result.conditions.join('，'))]))
  assert.deepEqual(result.conditions, ['上海','医疗 AI','会 Python','产品经理','仅二度人脉'])
  assert.equal(result.searchText, '上海 医疗 AI 会 Python 产品经理')
  assert.ok(matchesConditions({degree:2,province:'上海市',regionCity:'浦东新区'}, result.filters))
  assert.ok(!matchesConditions({degree:2,regionCity:'北京'}, result.filters))
  assert.ok(!matchesConditions({degree:1,regionCity:'上海市'}, result.filters))
  assert.ok(!matchesConditions({location:'上海市'}, result.filters))
  assert.deepEqual(next('改成北京').conditions, ['北京','医疗 AI','会 Python','产品经理','仅二度人脉'])
  assert.deepEqual(next('再加上南京').filters.cities, ['北京','南京'])
  assert.deepEqual(next('把产品经理改为工程师').filters.roles,['工程师'])
  assert.deepEqual(next('二度以内').filters.scope, '二度以内')
  assert.ok(matchesConditions({degree:1,location:'江苏省 · 南京市'},result.filters))
  assert.deepEqual(next('去掉医疗 AI').conditions,['北京','南京','会 Python','工程师','二度以内'])
  assert.deepEqual(next('不限制城市，关系不限').conditions,['会 Python','工程师'])
  assert.ok(matchesConditions({location:'江苏省 · 苏州市'},result.filters))
  assert.deepEqual(next('排除外包').conditions,['会 Python','工程师','排除外包'])
  assert.ok(!matchesConditions({bio:'外包项目'}, result.filters))
  assert.deepEqual(next('重新搜索 深圳，设计师').conditions,['深圳','设计师'])
  assert.deepEqual(next('清空条件').conditions,[])
  assert.deepEqual(next('仅好友').conditions,['一度好友'])
  assert.equal(result.searchText,'')
  assert.equal(result.hasTopic,false)
})

test('找人只把当前有效主题交给向量模型，先筛人脉与城市，只有范围时无需向量', async () => {
  const { loadServerModules } = await import('../scripts/load-server-modules.mjs')
  const mock = 'data:text/javascript,' + encodeURIComponent(`
    export const mongoEnabled=()=>false, hiddenUserIds=()=>new Set(), searchOpenServicePosts=()=>[]
    export const listPeerIds=()=>['a'],loadAllConnections=()=>[],buildAdjacency=()=>new Map()
    const card=(id,degree,regionCity)=>({id,name:id,degree,bio:'医疗 AI 产品经理',regionCity})
    export const listNetworkPeople=()=>[card('a',1,'上海'),card('b',2,'上海'),card('c',2,'北京')]
    export const listAllDiscoverablePeople=()=>[card('d',undefined,'上海')]
    export const searches=[], PERSON_VECTOR_MIN_SIM=.45
    export function semanticMatches(people,query){
      searches.push([people.map(p=>p.id),query])
      return people.map(p=>({id:p.id,similarity:.8}))
    }
  `)
  const hooks=loadServerModules(new Map([
    '@server/db/mongo','@server/network/people','@server/network/publicDirectory',
    '@server/network/connectionGraph','@server/network/repository','@server/social/blocks',
    '@server/social/posts','./search/personEmbeddings',
  ].map(id=>[id,mock])))
  try {
    const {findPeople}=await import('../server/findPeople.ts')
    const {searches}=await import(mock)
    const initial={role:'user',text:'上海医疗 AI 产品经理'}
    const r=await findPeople('只看二度','self',[initial])
    assert.deepEqual(r.matchedIds,['b'])
    assert.deepEqual(searches,[[['b'],'上海 医疗 AI 产品经理']])
    const changed=await findPeople('换成北京','self',[initial,{role:'user',text:'只看二度'}])
    assert.deepEqual(changed.matchedIds,['c'])
    assert.equal(changed.searchText,'北京 医疗 AI 产品经理')
    assert.deepEqual(searches.at(-1),[['c'],changed.searchText])
    const scope=await findPeople('只看二度以内','self')
    assert.deepEqual(scope.matchedIds,['a','b','c'])
    assert.equal(searches.length,2)
  } finally { hooks.deregister() }
})
