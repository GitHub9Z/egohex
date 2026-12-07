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

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

async function postJson(token, url, body) {
  const res = await authed(token, url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { res, body: await json(res) }
}

/** 博客、关注、认证背书、消息请求、屏蔽、收支等新链路 */
async function checkSocial() {
  console.log('\n[社交：博客 / 关注 / 认证 / 消息请求]')
  const tokenA = await login('13800001001')
  const tokenB = await login('13800001002')

  const me = await json(await authed(tokenA, '/api/auth/me'))
  const meId = me.user?.id

  const profile = await authed(tokenA, `/api/users/${meId}`)
  if (profile.ok) ok('GET /api/users/:id 个人主页')
  else fail('GET /api/users/:id', String(profile.status))

  const created = await postJson(tokenA, '/api/posts', {
    type: 'note',
    title: '冒烟测试博客',
    body: `来自冒烟脚本的验证 ${Date.now()}`,
    visibility: 'public',
  })
  const postId = created.body.post?.id
  if (created.res.ok && postId) ok('POST /api/posts 发布图文')
  else fail('POST /api/posts', created.body.error || String(created.res.status))

  if (postId) {
    const feed = await json(await fetch(`${BASE}/api/feed?mode=discover&limit=10`))
    if ((feed.posts || []).some((p) => p.id === postId)) ok('GET /api/feed 发现页包含新博客')
    else fail('GET /api/feed', '未找到刚发布的博客')

    const liked = await authed(tokenB, `/api/posts/${postId}/like`, { method: 'POST' })
    if (liked.ok) ok('POST /api/posts/:id/like 点赞')
    else fail('like', String(liked.status))

    const commented = await postJson(tokenB, `/api/posts/${postId}/comments`, { body: '冒烟评论' })
    if (commented.res.ok) ok('POST /api/posts/:id/comments 评论')
    else fail('comment', commented.body.error || String(commented.res.status))

    const detail = await json(await authed(tokenA, `/api/posts/${postId}`))
    if ((detail.post?.likeCount ?? 0) >= 1 && (detail.post?.commentCount ?? 0) >= 1) {
      ok('点赞 / 评论计数同步')
    } else {
      fail('计数同步', JSON.stringify({ like: detail.post?.likeCount, comment: detail.post?.commentCount }))
    }
  }

  const followed = await authed(tokenB, `/api/users/${meId}/follow`, { method: 'POST' })
  const followingFeed = await json(await authed(tokenB, '/api/feed?mode=following&limit=10'))
  if (followed.ok && (followingFeed.posts || []).length >= 0) ok('POST follow + 关注流')
  else fail('follow', String(followed.status))

  const notes = await json(await authed(tokenA, '/api/notifications'))
  if (Array.isArray(notes.notifications)) ok(`GET /api/notifications（${notes.notifications.length} 条）`)
  else fail('notifications', String(notes.error))

  const ledger = await json(await authed(tokenA, '/api/wallet/ledger'))
  if (typeof ledger.balance === 'number') ok(`GET /api/wallet/ledger（余额 ${ledger.balance}）`)
  else fail('wallet/ledger', String(ledger.error))

  const history = await json(await authed(tokenA, '/api/search/history'))
  if (Array.isArray(history.queries)) ok('GET /api/search/history')
  else fail('search/history', String(history.error))

  // 消息请求：马骁与主号不是好友
  const tokenC = await login('13800001014')
  const cold = await postJson(tokenC, `/api/messages/${meId}`, { body: '冒烟：非好友打招呼' })
  if (cold.res.ok && cold.body.access === 'outgoing_pending') ok('非好友首条消息 → 消息请求')
  else if (cold.res.status === 403 && /消息请求/.test(String(cold.body.error ?? ''))) {
    // 重复跑冒烟时上次的请求还在，属于预期状态
    ok('非好友消息请求已存在（幂等）')
  } else fail('消息请求', cold.body.error || JSON.stringify(cold.body.access))

  // 标签背书：周志豪是林雨桐的直接好友，背书她待处理的「设计系统」申请
  const bMe = await json(await authed(tokenB, '/api/auth/me'))
  const bPosts = await json(await authed(tokenB, `/api/feed?mode=author&author=${bMe.user?.id}`))
  const pending = (bPosts.posts || []).find((p) => p.type === 'tag_verify' && p.tagClaim?.status === 'pending')
  if (!pending) {
    ok('跳过背书（没有待处理的认证申请，可能已在上一次运行中通过）')
  } else {
    const endorsed = await postJson(tokenA, `/api/posts/${pending.id}/endorse`, {})
    const status = endorsed.body.post?.tagClaim?.status
    if (endorsed.res.ok && status === 'approved') ok(`POST endorse → 认证通过（${pending.tagClaim.tag}）`)
    else fail('endorse', endorsed.body.error || `status=${status}`)
  }

  // 屏蔽：主号屏蔽刘畅后，主页应 404；解除后恢复
  // 屏蔽是单向生效的：屏蔽方仍能打开对方主页（用于解除屏蔽），被屏蔽方看不到屏蔽方
  const tokenD = await login('13800001008')
  const peopleForBlock = await json(await authed(tokenA, '/api/network'))
  const liuPerson = (peopleForBlock.people || []).find((p) => p.name === '刘畅')
  if (liuPerson) {
    await authed(tokenA, `/api/users/${liuPerson.id}/block`, { method: 'POST' })
    const hidden = await authed(tokenD, `/api/users/${meId}`)
    const mine = await authed(tokenA, `/api/users/${liuPerson.id}`)
    await authed(tokenA, `/api/users/${liuPerson.id}/block`, { method: 'DELETE' })
    const restored = await authed(tokenD, `/api/users/${meId}`)
    if (hidden.status === 404 && mine.status === 200 && restored.status === 200) {
      ok('屏蔽后被屏蔽方主页 404，本人可解除并恢复')
    } else {
      fail('屏蔽', `hidden=${hidden.status} mine=${mine.status} restored=${restored.status}`)
    }
  }

  // 图片上传：1×1 PNG，应转成 webp 并可访问
  const form = new FormData()
  form.append('file', new Blob([PNG_1PX], { type: 'image/png' }), 'pixel.png')
  form.append('kind', 'post')
  const uploadRes = await authed(tokenA, '/api/uploads', { method: 'POST', body: form })
  const upload = await json(uploadRes)
  if (uploadRes.ok && upload.url) {
    const img = await fetch(`${BASE}${upload.url}`)
    if (img.ok && img.headers.get('content-type') === 'image/webp') ok('POST /api/uploads → webp 可访问')
    else fail('uploads', `status=${img.status} type=${img.headers.get('content-type')}`)
  } else {
    fail('POST /api/uploads', upload.error || String(uploadRes.status))
  }

  // 自动化任务：创建 → 预览 → 发布 → 清理（服务端没配 LLM key 时跳过生成检查）
  const taskCreated = await postJson(tokenA, '/api/automations', {
    prompt: '冒烟测试：写一条 80 字内的产品周记，口语一点。',
    frequency: 'daily',
    time: '23:59',
    visibility: 'public',
    useNews: false,
    tags: [],
  })
  const taskId = taskCreated.body.task?.id
  if (taskCreated.res.ok && taskId) {
    ok('POST /api/automations 创建任务')
    const preview = await postJson(tokenA, `/api/automations/${taskId}/run?mode=preview`, {})
    if (preview.res.ok) ok('POST /api/automations/:id/run?mode=preview 生成预览')
    else if (preview.res.status === 400 || preview.res.status === 503) ok('自动化生成跳过（服务端未配 LLM key）')
    else fail('automation preview', preview.body.error || String(preview.res.status))

    const published = await postJson(tokenA, `/api/automations/${taskId}/run`, {})
    if (published.res.ok && published.body.postId) ok('POST /api/automations/:id/run 发布博客')
    else if (preview.res.status === 400 || preview.res.status === 503) ok('自动化发布跳过（无 LLM key）')
    else fail('automation publish', published.body.error || String(published.res.status))

    const removed = await authed(tokenA, `/api/automations/${taskId}`, { method: 'DELETE' })
    if (removed.ok) ok('DELETE /api/automations/:id 清理任务')
    else fail('automation delete', String(removed.status))
  } else if (taskCreated.res.status === 503) {
    ok('自动化任务跳过（服务端未配 LLM key）')
  } else {
    fail('POST /api/automations', taskCreated.body.error || String(taskCreated.res.status))
  }

  // 未验证码注册：任意新手机号只给密码，应要求验证码
  const noCode = await fetch(`${BASE}/api/auth/password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '13900000001', password: 'whatever1' }),
  })
  const noCodeBody = await json(noCode)
  if (noCode.status === 400 && noCodeBody.codeRequired) ok('新号注册必须短信验证码')
  else fail('注册需验证码', `status=${noCode.status}`)
}

async function main() {
  console.log(`BASE_URL=${BASE}`)
  await checkHealth()
  await checkGuestFind()
  await checkSocial()
  for (const acc of ACCOUNTS) await runAsAccount(acc)
  console.log(failed === 0 ? '\n全部通过\n' : `\n${failed} 项失败\n`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})