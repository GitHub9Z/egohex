/**
 * 平台 API 冒烟：多账号登录并走核心链路
 * 用法：BASE_URL=http://localhost:3000 node scripts/platform-smoke.mjs
 */
import { config } from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
config({ path: path.join(root, '.env.local') })

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const PASSWORD = process.env.SEED_PASSWORD || 'egohex1'

const ACCOUNTS = [
  { phone: '13800001001', label: '周志豪·主号' },
  { phone: '13800001014', label: '马骁·空人脉' },
  { phone: '13800001008', label: '刘畅·公开账户' },
]

let failed = 0

function ok(msg) {
  console.log(`  ✓ ${msg}`)
}

function fail(msg, detail) {
  failed += 1
  console.error(`  ✗ ${msg}${detail ? ` — ${detail}` : ''}`)
}

async function json(res) {
  return res.json().catch(() => ({}))
}

async function login(phone) {
  const res = await fetch(`${BASE}/api/auth/password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password: PASSWORD }),
  })
  const body = await json(res)
  if (!res.ok) throw new Error(body.error || res.status)
  return body.token
}

async function authed(token, path, init = {}) {
  const headers = { ...(init.headers || {}), Authorization: `Bearer ${token}` }
  return fetch(`${BASE}${path}`, { ...init, headers })
}

async function checkHealth() {
  console.log('\n[health]')
  const res = await fetch(`${BASE}/api/health`)
  if (res.ok) ok('GET /api/health')
  else fail('GET /api/health', String(res.status))
}

async function checkGuestFind() {
  console.log('\n[访客·自然语言找人]')
  const res = await fetch(`${BASE}/api/find-people`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: '找上海的设计朋友', attachmentNames: [] }),
  })
  const body = await json(res)
  if (!res.ok) return fail('POST /api/find-people', body.error)
  const n = body.matchedIds?.length ?? 0
  ok(`检索完成 source=${body.source} 匹配 ${n} 人`)
}

async function runAsAccount({ phone, label }) {
  console.log(`\n[${label} ${phone}]`)
  let token
  try {
    token = await login(phone)
    ok('密码登录')
  } catch (e) {
    fail('密码登录', e.message)
    return
  }

  const me = await authed(token, '/api/auth/me')
  if (me.ok) ok('GET /api/auth/me')
  else fail('GET /api/auth/me', String(me.status))

  const home = await json(await authed(token, '/api/home/people'))
  const hres = await authed(token, '/api/home/people')
  if (hres.ok) ok(`首页人脉 ${home.people?.length ?? 0} 人`)
  else fail('GET /api/home/people', String(hres.status))

  const findRes = await authed(token, '/api/find-people', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: '帮我找会做增长或出海的二度朋友', attachmentNames: [] }),
  })
  const find = await json(findRes)
  if (findRes.ok) {
    ok(`找人 source=${find.source} 匹配 ${find.matchedIds?.length ?? 0} intent=${(find.intent || '').slice(0, 40)}…`)
  } else fail('POST /api/find-people', find.error)

  const netRes = await authed(token, '/api/network')
  const net = await json(netRes)
  if (netRes.ok) ok(`我的人脉 ${net.people?.length ?? 0} 人`)
  else fail('GET /api/network', String(netRes.status))

  const balRes = await json(await authed(token, '/api/ecoin/balance'))
  const bal = await authed(token, '/api/ecoin/balance')
  if (bal.ok) ok(`E-Coin 余额 ${balRes.balance ?? '?'}`)
  else fail('GET /api/ecoin/balance', String(bal.status))

  const cardRes = await authed(token, '/api/profile/card')
  if (cardRes.ok) ok('GET /api/profile/card')
  else fail('GET /api/profile/card', String(cardRes.status))

  const threadsRes = await json(await authed(token, '/api/messages'))
  const tres = await authed(token, '/api/messages')
  if (tres.ok) ok(`私信会话 ${threadsRes.threads?.length ?? 0}`)
  else fail('GET /api/messages', String(tres.status))

  const inviteRes = await json(
    await authed(token, '/api/invite', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
  )
  const ir = await authed(token, '/api/invite', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (ir.ok && inviteRes.url) ok('POST /api/invite 生成链接')
  else fail('POST /api/invite', inviteRes.error || String(ir.status))

  if (phone === '13800001001') {
    const pool = [...(home.people || []), ...(find.people || [])]
    const seen = new Set()
    const unique = pool.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
    const unlockTarget =
      unique.find((p) => p.degree === 2 && !p.canDm) ||
      unique.find((p) => p.visibility === 'public' && !p.canDm)
    if (unlockTarget) {
      const quoteRes = await json(
        await authed(token, `/api/network/purchase/quote?targetId=${encodeURIComponent(unlockTarget.id)}`),
      )
      const q = await authed(token, `/api/network/purchase/quote?targetId=${encodeURIComponent(unlockTarget.id)}`)
      if (q.ok && quoteRes.quote) ok(`解锁报价(${unlockTarget.name}) ${quoteRes.quote.price} E-Coin`)
      else fail('GET purchase/quote', quoteRes.error || String(q.status))
    } else {
      ok('跳过解锁报价（本轮匹配均为一度好友）')
    }
  }

  const pubQuote = await authed(token, '/api/profile/public-account')
  if (pubQuote.ok) ok('GET /api/profile/public-account')
  else fail('GET public-account', String(pubQuote.status))
}

async function main() {
  console.log(`BASE_URL=${BASE}`)
  await checkHealth()
  await checkGuestFind()
  for (const acc of ACCOUNTS) await runAsAccount(acc)
  console.log(failed === 0 ? '\n全部通过\n' : `\n${failed} 项失败\n`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})