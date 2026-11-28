import type { IncomingMessage, ServerResponse } from 'node:http'
import { createSession, getUserByToken, revokeToken, upsertUserByPhone } from './store'
import { issueOtp, verifyOtp } from './sms'
import { normalizePhone } from './phone'
import type { AccountUser } from './types'

const SHOW_SMS_CODE = process.env.AUTH_SHOW_SMS_CODE === 'true'

async function readJson<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const text = Buffer.concat(chunks).toString() || '{}'
  return JSON.parse(text) as T
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function bearerToken(req: IncomingMessage): string | null {
  const h = req.headers.authorization
  if (!h?.startsWith('Bearer ')) return null
  return h.slice(7).trim() || null
}

export async function handleSendSms(req: IncomingMessage, res: ServerResponse) {
  try {
    const body = await readJson<{ phone?: string }>(req)
    const phone = normalizePhone(body.phone ?? '')
    if (!phone) {
      sendJson(res, 400, { error: '请输入有效的中国大陆手机号' })
      return
    }

    const { code, ttlSec } = issueOtp(phone)
    console.log(`[auth][sms] ${phone} → ${code} (${ttlSec}s)`)

    sendJson(res, 200, {
      ok: true,
      ttl: ttlSec,
      ...(SHOW_SMS_CODE ? { mockCode: code } : {}),
    })
  } catch (err) {
    const status = (err as Error & { status?: number }).status ?? 500
    const message = err instanceof Error ? err.message : '发送失败'
    sendJson(res, status, { error: message })
  }
}

export async function handleVerifySms(req: IncomingMessage, res: ServerResponse) {
  try {
    const body = await readJson<{ phone?: string; code?: string; displayName?: string }>(req)
    const phone = normalizePhone(body.phone ?? '')
    const code = (body.code ?? '').trim()
    if (!phone || !code) {
      sendJson(res, 400, { error: '请输入手机号与验证码' })
      return
    }
    if (!verifyOtp(phone, code)) {
      sendJson(res, 401, { error: '验证码错误或已过期' })
      return
    }

    const { user, isNew } = await upsertUserByPhone(phone, body.displayName)
    const session = await createSession(user.id)
    sendJson(res, 200, {
      user: publicUser(user),
      token: session.token,
      expiresAt: session.expiresAt,
      isNewUser: isNew,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : '验证失败'
    sendJson(res, 500, { error: message })
  }
}

function publicUser(user: AccountUser) {
  return {
    id: user.id,
    phoneMasked: user.phoneMasked,
    displayName: user.displayName,
    createdAt: user.createdAt,
  }
}

export async function handleMe(req: IncomingMessage, res: ServerResponse) {
  const token = bearerToken(req)
  if (!token) {
    sendJson(res, 401, { error: '未登录' })
    return
  }
  const user = await getUserByToken(token)
  if (!user) {
    sendJson(res, 401, { error: '登录已过期' })
    return
  }
  sendJson(res, 200, { user: publicUser(user) })
}

export async function handleLogout(req: IncomingMessage, res: ServerResponse) {
  const token = bearerToken(req)
  if (token) await revokeToken(token)
  sendJson(res, 200, { ok: true })
}