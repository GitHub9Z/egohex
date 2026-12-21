import assert from 'node:assert/strict'
import { copyFile, mkdir, mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadServerModules } from '../scripts/load-server-modules.mjs'
import { AGENT_SOURCES } from '../src/lib/agentBrand.ts'

const mod = (source) => 'data:text/javascript,' + encodeURIComponent(source)
const hooks = loadServerModules(
  new Map([
    ['next/server', mod('export const NextResponse = Response')],
    [
      '@server/apiKeys/store',
      mod(`
    export const getOrCreateAgentKey = async () => 'private-test-key'
    export const getOrCreateWorkbuddyKey = getOrCreateAgentKey
    export const userByApiKey = async () => ({userId:'test'})
  `),
    ],
    [
      '@server/profile/cardRepository',
      mod("export const getUserCard = async () => ({displayName:'测试作者',bio:'测试简介'})"),
    ],
    [
      '@server/http',
      mod(`
    export const requireMongo = () => {}
    export const requireUser = async () => ({id:'test'})
    export const errorResponse = e => { throw e }
  `),
    ],
  ]),
)
const { GET, OPTIONS } = await import('../app/api/ai/v1/publish-spec/route.ts')
const { GET: agent } = await import('../app/api/keys/agent-prompt/route.ts')
const { GET: workbuddy } = await import('../app/api/keys/workbuddy-prompt/route.ts')
const { GET: me } = await import('../app/api/ai/v1/me/route.ts')
hooks.deregister()

const official = 'https://www.egohex.com'
const path = '/api/ai/v1/publish-spec'
const bundled = new URL('../server/agent/publish-spec.json', import.meta.url)

test('官网规范可匿名读取，热更新、校验失败和撤销覆盖都在同一进程内生效', async (t) => {
  // This test file has its own node:test worker. Never write to the project's server/data.
  const previous = process.cwd()
  const root = await mkdtemp(join(tmpdir(), 'egohex-spec-'))
  t.after(async () => {
    process.chdir(previous)
    await rm(root, { recursive: true, force: true })
  })
  await mkdir(join(root, 'server/agent'), { recursive: true })
  await mkdir(join(root, 'server/data'))
  await copyFile(bundled, join(root, 'server/agent/publish-spec.json'))
  process.chdir(root)
  const override = join(root, 'server/data/publish-spec.json')
  const res = await GET()
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('Cache-Control'), 'no-store')
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*')
  assert.equal(OPTIONS().status, 204)
  const spec = await res.json()
  assert.equal(spec.origin, official)
  assert.deepEqual(spec.publish.required.source, AGENT_SOURCES)
  assert.deepEqual(spec.publish.required.format, ['text', 'markdown', 'html'])
  assert.equal(spec.publish.path, '/api/ai/v1/posts')
  assert.equal(spec.uploads.multipart.path, '/api/uploads')
  assert.match(spec.uploads.multipart.example, /file=@/)
  assert.match(spec.uploads.direct.transfer.example, /--upload-file/)
  assert.match(spec.uploads.prepare, /二进制/)
  assert.match(spec.uploads.verify, /解码/)
  assert.doesNotMatch(JSON.stringify(spec), /private-test-key|ehk_|测试作者|测试简介/)
  const update = { ...spec, version: '1.0.1', errors: '更新后的错误处理' }
  await writeFile(override, JSON.stringify(update))
  assert.deepEqual(await (await GET()).json(), update)
  for (const broken of [
    '{',
    '{}',
    JSON.stringify({ ...spec, origin: 'https://example.org' }),
    JSON.stringify({ ...spec, auth: 'ehk_' + 'x'.repeat(32) }),
    JSON.stringify({ ...spec, publish: { ...spec.publish, path: '//example.org/posts' } }),
    JSON.stringify({ ...spec, uploads: { ...spec.uploads, direct: {} } }),
    JSON.stringify({ ...spec, publish: { ...spec.publish, required: {} } }),
  ]) {
    await writeFile(override, broken)
    const response = await GET()
    assert.equal(response.status, 503)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await response.json(), { error: '发布规范暂不可用，请稍后重试' })
  }
  await unlink(override)
  assert.deepEqual(await (await GET()).json(), spec)
})

test('各执行者、定时任务与旧版 WorkBuddy 只引用同一个实时规范，保留任务与身份', async () => {
  const info = await (await me(new Request(official + '/api/ai/v1/me'))).json()
  assert.equal(info.publishSpecUrl, path)
  const check = async (res, source, task) => {
    assert.equal(res.headers.get('cache-control'), 'private, no-store')
    const { prompt } = await res.json()
    assert.ok(prompt.includes(official + path))
    assert.ok(prompt.includes('执行者标识：' + source))
    assert.match(prompt, /每次定时触发/)
    assert.equal(prompt.split('private-test-key').length, 2)
    assert.equal(prompt.split('{{TASK}}').length, task ? 2 : 1)
    assert.doesNotMatch(
      prompt,
      /\/api\/uploads|\/api\/ai\/v1\/(posts|accounts|profile)|multipart\/form-data|uploadUrl/,
    )
    return prompt
  }
  for (const source of AGENT_SOURCES) {
    for (const task of [false, true]) {
      const req = new Request(official + '/api/keys/agent-prompt?source=' + source + (task ? '&mode=task' : ''))
      const prompt = await check(await agent(req), source, task)
      assert.match(prompt, /测试作者/)
      assert.match(prompt, /测试简介/)
      assert.equal(prompt.includes('开始前必须追问用户'), !task)
    }
  }
  await check(await workbuddy(new Request(official + '/api/keys/workbuddy-prompt')), 'WORKBUDDY', false)
  const digest = await readFile(
    new URL('../docs/industry-faces/WORKBUDDY_DAILY_DIGEST_PROMPT.md', import.meta.url),
    'utf8',
  )
  assert.ok(digest.includes(official + path))
  assert.doesNotMatch(digest, /\/api\/uploads|\/api\/ai\/v1\/posts/)
})
