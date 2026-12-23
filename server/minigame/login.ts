import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { get } from 'node:https'
import type { Db } from 'mongodb'
import type { IdentityProof, MiniPlatform, PilotIdentity } from '@/lib/miniGame'
import { fail } from '@server/errors'

const appId = (platform: MiniPlatform) =>
  platform === 'wechat'
    ? process.env.WECHAT_MINIGAME_APP_ID?.trim() || 'wxba986f84b5c25e75'
    : process.env.DOUYIN_MINIGAME_APP_ID?.trim() || ''
const secretFor = (platform: MiniPlatform) =>
  platform === 'wechat'
    ? process.env.WECHAT_MINIGAME_SECRET?.trim()
    : process.env.DOUYIN_MINIGAME_SECRET?.trim()
export const configured = (platform: MiniPlatform) => !!(appId(platform) && secretFor(platform))
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
type Session = { _id: string; account: string; platform?: MiniPlatform; expiresAt: Date; sealed?: string }
const sessions = (db: Db) => db.collection<Session>('minigame_sessions')
type Credentials = { openId: string; sessionKey: string }

// Keep the code, AppSecret and session_key out of fetch tracing, application logs and game replies.
async function exchange(code: string, platform: MiniPlatform): Promise<Credentials> {
  const wx = platform === 'wechat'
  const label = wx ? '微信' : '抖音'
  const secret = secretFor(platform)
  const appid = appId(platform)
  if (!appid || !secret) fail(503, label + '登录尚未配置')
  const url = new URL(
    wx
      ? 'https://api.weixin.qq.com/sns/jscode2session'
      : 'https://minigame.zijieapi.com/mgplatform/api/apps/jscode2session',
  )
  url.search = new URLSearchParams(
    wx ? { appid, secret, js_code: code, grant_type: 'authorization_code' } : { appid, secret, code },
  ).toString()
  const unavailable = () => fail(502, label + '登录服务暂不可用')
  const raw = await new Promise<string>((resolve, reject) => {
    const request = get(
      url,
      { signal: AbortSignal.timeout(6000), headers: { 'Content-Type': 'application/json' } },
      (res) => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (chunk: string) => {
          body += chunk
          if (body.length > 16384) request.destroy(new Error('Invalid reply'))
        })
        res.on('end', () => (res.statusCode === 200 ? resolve(body) : reject()))
        res.on('error', reject)
      },
    )
    request.on('error', reject)
  }).catch(unavailable)
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    return unavailable()
  }
  const error = wx ? data?.errcode : data?.error
  if ([40029, 40163, 40018, 40019].includes(data?.errcode ?? error)) fail(401, '登录凭证失效，请重新登录')
  if (
    error ||
    (!wx && error !== 0) ||
    typeof data?.openid !== 'string' ||
    !data.openid ||
    typeof data?.session_key !== 'string' ||
    !data.session_key
  )
    fail(502, label + '登录失败')
  return { openId: data.openid, sessionKey: data.session_key }
}

// A database dump alone must not contain a usable platform signing key.
// Only the random bearer token in the current request can unseal this session.
function seal(token: string, account: string, key: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(token, 'hex'), iv)
  cipher.setAAD(Buffer.from(account))
  return Buffer.concat([iv, cipher.update(key, 'utf8'), cipher.final(), cipher.getAuthTag()]).toString(
    'base64',
  )
}
function unseal(token: string, account: string, sealed: string) {
  const b = Buffer.from(sealed, 'base64')
  try {
    const cipher = createDecipheriv('aes-256-gcm', Buffer.from(token, 'hex'), b.subarray(0, 12))
    cipher.setAAD(Buffer.from(account))
    cipher.setAuthTag(b.subarray(-16))
    return Buffer.concat([cipher.update(b.subarray(12, -16)), cipher.final()]).toString('utf8')
  } catch {
    return fail(401, '请重新登录')
  }
}
export async function login(
  db: Db,
  code: string,
  resolveCode: (code: string, platform: MiniPlatform) => Promise<Credentials | string> = exchange,
  platform: MiniPlatform = 'wechat',
) {
  if (typeof code !== 'string' || !/^[A-Za-z0-9_.-]{6,512}$/.test(code)) fail(400, '无效登录凭证')
  const result = await resolveCode(code, platform)
  const { openId, sessionKey } = typeof result === 'string' ? { openId: result, sessionKey: '' } : result
  const account = digest(platform + ':' + appId(platform) + ':' + openId)
  const token = randomBytes(32).toString('hex')
  await sessions(db).insertOne({
    _id: digest(token),
    account,
    platform,
    ...(sessionKey && { sealed: seal(token, account, sessionKey) }),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  })
  return { account, token }
}

export async function authorize(db: Db, token: string | null, platform: MiniPlatform = 'wechat') {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) fail(401, '请重新登录')
  const session = await sessions(db).findOne({ _id: digest(token), expiresAt: { $gt: new Date() } })
  if (!session || (session.platform ?? 'wechat') !== platform) fail(401, '请重新登录')
  return session.account
}

function avatar(value: unknown, platform: MiniPlatform) {
  if (typeof value !== 'string' || value.length > 2048) return
  try {
    const url = new URL(value)
    const domains =
      platform === 'wechat'
        ? ['qlogo.cn', 'qpic.cn']
        : [
            'douyinpic.com',
            'douyincdn.com',
            'byteimg.com',
            'pstatp.com',
            'snssdk.com',
            'bytedance.com',
            'toutiaoimg.com',
            'zijieapi.com',
          ]
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      domains.some((d) => url.hostname === d || url.hostname.endsWith('.' + d))
    )
      return url.href
  } catch {
    /* Reject malformed and non-platform avatar URLs. */
  }
}

export async function verifiedIdentity(
  db: Db,
  token: string,
  account: string,
  platform: MiniPlatform,
  proof: IdentityProof,
): Promise<PilotIdentity> {
  if (
    !proof ||
    typeof proof.rawData !== 'string' ||
    proof.rawData.length > 8192 ||
    typeof proof.signature !== 'string' ||
    !/^[a-f0-9]{40}$/i.test(proof.signature)
  )
    fail(400, '缺少平台签名')
  const session = await sessions(db).findOne({
    _id: digest(token),
    account,
    platform,
    expiresAt: { $gt: new Date() },
  })
  if (!session?.sealed) fail(401, '请重新登录')
  const key = unseal(token, account, session.sealed)
  // Both game SDKs specify this signature over the original, unmodified rawData.
  const expected = createHash('sha1').update(proof.rawData).update(key).digest()
  if (!timingSafeEqual(expected, Buffer.from(proof.signature, 'hex'))) fail(403, '授权校验失败，请重新登录')
  let data
  try {
    data = JSON.parse(proof.rawData)
  } catch {
    fail(400, '授权资料无效')
  }
  const name =
    typeof data?.nickName === 'string'
      ? Array.from(data.nickName.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069\u200b\ufeff]/gu, '').trim())
          .slice(0, 32)
          .join('')
      : ''
  const avatarUrl = avatar(data?.avatarUrl, platform)
  if (!name || ['微信用户', '抖音用户', '未授权玩家', '匿名用户'].includes(name) || !avatarUrl)
    fail(422, '平台未返回有效昵称和头像')
  return { name, avatarUrl }
}
