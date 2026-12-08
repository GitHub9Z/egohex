import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'

export type FeishuGrant = {
  userId: string
  openId: string
  unionId?: string
  name: string
  avatarUrl?: string
  accessToken: string
  refreshToken: string
  expiresAt: number
  scope?: string
  spaceId?: string
  spaceName?: string
  syncedAt?: string
  updatedAt: string
}

function app() {
  return {
    appId: (process.env.FEISHU_APP_ID ?? '').trim(),
    appSecret: (process.env.FEISHU_APP_SECRET ?? '').trim(),
    redirectUri: (process.env.FEISHU_REDIRECT_URI ?? '').trim(),
    scopes: (
      process.env.FEISHU_SCOPES ??
      'wiki:wiki:readonly docx:document:readonly drive:drive:readonly offline_access'
    ).split(/\s+/).filter(Boolean),
  }
}

export function feishuConfigured(): boolean {
  const c = app()
  return Boolean(c.appId && c.appSecret && c.redirectUri)
}

async function col() {
  const db = await getDb()
  return db.collection<FeishuGrant>('feishu_grants')
}

const secret = () => process.env.FEISHU_TOKEN_SECRET || process.env.FEISHU_APP_SECRET || 'egohex-feishu-dev'

function tokenKey(): Buffer {
  return createHash('sha256').update(secret()).digest()
}

function encToken(plain: string): string {
  if (!plain) return ''
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', tokenKey(), iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')
}

function decToken(payload: string): string {
  if (!payload) return ''
  try {
    const buf = Buffer.from(payload, 'base64')
    const decipher = createDecipheriv('aes-256-gcm', tokenKey(), buf.subarray(0, 12))
    decipher.setAuthTag(buf.subarray(12, 28))
    return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8')
  } catch {
    return ''
  }
}


export function signState(userId: string): string {
  const ts = Date.now()
  const sig = createHmac('sha256', secret()).update(`${userId}.${ts}`).digest('base64url')
  return Buffer.from(JSON.stringify({ u: userId, t: ts, s: sig })).toString('base64url')
}

export function verifyState(state: string): string | null {
  try {
    const { u, t, s } = JSON.parse(Buffer.from(state, 'base64url').toString('utf8')) as {
      u: string
      t: number
      s: string
    }
    if (Date.now() - t > 10 * 60 * 1000) return null
    const expect = createHmac('sha256', secret()).update(`${u}.${t}`).digest('base64url')
    return expect === s ? u : null
  } catch {
    return null
  }
}

export function authorizeUrl(userId: string): string {
  const c = app()
  const params = new URLSearchParams({
    app_id: c.appId,
    redirect_uri: c.redirectUri,
    state: signState(userId),
    scope: c.scopes.join(' '),
  })
  return `https://open.feishu.cn/open-apis/authen/v1/index?${params}`
}

type TokenData = {
  access_token: string
  refresh_token: string
  expires_in: number
  refresh_token_expires_in?: number
  scope?: string
}

function unwrap<T>(body: unknown): T {
  const b = body as { data?: T } & T
  return (b?.data ?? b) as T
}

async function tokenRequest(payload: Record<string, string>): Promise<TokenData> {
  const c = app()
  const res = await fetch('https://open.feishu.cn/open-apis/authen/v2/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, client_id: c.appId, client_secret: c.appSecret }),
    signal: AbortSignal.timeout(15_000),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`飞书令牌接口 HTTP ${res.status}`)
  const data = unwrap<TokenData>(body)
  if (!data?.access_token) throw new Error('飞书未返回 access_token')
  return data
}

export async function exchangeCode(code: string): Promise<TokenData> {
  return tokenRequest({
    grant_type: 'authorization_code',
    code,
    redirect_uri: app().redirectUri,
  })
}

export async function refreshUserToken(refreshToken: string): Promise<TokenData> {
  return tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken })
}

export async function fetchUserInfo(accessToken: string): Promise<{
  open_id: string
  union_id?: string
  name: string
  avatar_url?: string
}> {
  const res = await fetch('https://open.feishu.cn/open-apis/authen/v1/user_info', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  })
  const body = await res.json().catch(() => ({}))
  const data = unwrap<{ open_id: string; union_id?: string; name: string; avatar_url?: string }>(body)
  if (!res.ok || !data?.open_id) throw new Error('获取飞书用户信息失败')
  return data
}

export async function saveGrant(userId: string, tokens: TokenData, profile: { openId: string; unionId?: string; name: string; avatarUrl?: string }) {
  if (!mongoEnabled()) throw new Error('未启用数据库')
  const now = new Date().toISOString()
  await (await col()).updateOne(
    { userId },
    {
      $set: {
        userId,
        openId: profile.openId,
        ...(profile.unionId ? { unionId: profile.unionId } : {}),
        name: profile.name,
        ...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
        accessToken: encToken(tokens.access_token),
        refreshToken: encToken(tokens.refresh_token),
        expiresAt: Date.now() + Math.max(60, tokens.expires_in) * 1000,
        ...(tokens.scope ? { scope: tokens.scope } : {}),
        updatedAt: now,
      },
    },
    { upsert: true },
  )
}

export async function getGrant(userId: string): Promise<FeishuGrant | null> {
  if (!mongoEnabled()) return null
  return (await col()).findOne({ userId })
}

export async function getValidAccessToken(userId: string): Promise<{ accessToken: string; grant: FeishuGrant } | null> {
  const grant = await getGrant(userId)
  if (!grant) return null
  if (grant.expiresAt > Date.now() + 60_000) return { accessToken: decToken(grant.accessToken), grant }
  try {
    const tokens = await refreshUserToken(decToken(grant.refreshToken))
    await saveGrant(userId, tokens, {
      openId: grant.openId,
      unionId: grant.unionId,
      name: grant.name,
      avatarUrl: grant.avatarUrl,
    })
    return { accessToken: tokens.access_token, grant: { ...grant, accessToken: encToken(tokens.access_token) } }
  } catch {
    return null
  }
}

export async function setGrantSpace(userId: string, spaceId: string, spaceName: string) {
  await (await col()).updateOne({ userId }, { $set: { spaceId, spaceName, updatedAt: new Date().toISOString() } })
}

export async function deleteGrant(userId: string): Promise<void> {
  if (!mongoEnabled()) return
  await (await col()).deleteOne({ userId })
  await (await getDb()).collection('feishu_chunks').deleteMany({ userId })
}

export function shortHash(input: string): string {
  return createHash('sha1').update(input).digest('hex').slice(0, 12)
}

export function newNonce(): string {
  return randomUUID()
}
