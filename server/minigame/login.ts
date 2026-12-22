import { createHash, randomBytes } from 'node:crypto'
import { get } from 'node:https'
import type { Db } from 'mongodb'
import { fail } from '@server/errors'

const appId = () => process.env.WECHAT_MINIGAME_APP_ID?.trim() || 'wxba986f84b5c25e75'
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const sessions = (db: Db) => db.collection<{ _id: string; account: string; expiresAt: Date }>('minigame_sessions')

// Keep the code, AppSecret and session_key out of fetch tracing, application logs and game replies.
async function exchange(code: string) {
  const secret = process.env.WECHAT_MINIGAME_SECRET?.trim()
  if (!secret) fail(503, '微信登录尚未配置')
  const url = new URL('https://api.weixin.qq.com/sns/jscode2session')
  url.search = new URLSearchParams({
    appid: appId(), secret, js_code: code, grant_type: 'authorization_code',
  }).toString()
  const raw = await new Promise<string>((resolve, reject) => {
    const request = get(url, { signal: AbortSignal.timeout(6000) }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => {
        body += chunk
        if (body.length > 16384) request.destroy(new Error('Invalid reply'))
      })
      res.on('end', () => res.statusCode === 200 ? resolve(body) : reject())
      res.on('error', reject)
    })
    request.on('error', reject)
  }).catch(() => fail(502, '微信登录服务暂不可用'))
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    fail(502, '微信登录服务暂不可用')
  }
  if (data?.errcode === 40029 || data?.errcode === 40163) fail(401, '登录凭证失效，请重新登录')
  if (data?.errcode || typeof data?.openid !== 'string' || !data.openid) fail(502, '微信登录失败')
  return data.openid as string
}

export async function login(db: Db, code: string, resolveCode = exchange) {
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{6,256}$/.test(code)) fail(400, '无效登录凭证')
  const openId = await resolveCode(code)
  const account = digest('wechat:' + appId() + ':' + openId)
  const token = randomBytes(32).toString('hex')
  await sessions(db).insertOne({
    _id: digest(token),
    account,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  })
  return { account, token }
}

export async function authorize(db: Db, token: string | null) {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) fail(401, '请重新登录')
  const session = await sessions(db).findOne({ _id: digest(token), expiresAt: { $gt: new Date() } })
  if (!session) fail(401, '请重新登录')
  return session.account
}
