import {
  createSession,
  findUserByPhone,
  getUserByToken,
  isAiPersonaUser,
  revokeToken,
  upsertUserByPhone,
} from './store'
import { issueOtp, verifyOtp } from './otp'
import { deliverSmsCode } from './smsDeliver'
import { normalizePhone } from './phone'
import { tencentSmsConfigured } from './tencentSms'
import { aliyunSmsConfigured } from './aliyunSms'
import type { AccountUser } from './types'

const SHOW_SMS_CODE =
  process.env.AUTH_SHOW_SMS_CODE === 'true' && process.env.NODE_ENV !== 'production'

export type AuthServiceError = { status: number; error: string }

function publicUser(user: AccountUser) {
  return {
    id: user.id,
    phoneMasked: user.phoneMasked,
    displayName: user.displayName,
    createdAt: user.createdAt,
  }
}

function statusOf(err: unknown, fallback = 500) {
  return (err as Error & { status?: number }).status ?? fallback
}

export async function sendSmsCode(
  phoneRaw: string,
  ip = 'unknown',
): Promise<{ ok: true; ttl: number; mockCode?: string } | AuthServiceError> {
  const phone = normalizePhone(phoneRaw)
  if (!phone) return { status: 400, error: '请输入有效的中国大陆手机号' }

  const existing = await findUserByPhone(phone)
  if (existing && (await isAiPersonaUser(existing.id))) {
    return { status: 403, error: '该号码不可用' }
  }

  try {
    const { code, ttlSec } = await issueOtp(phone, ip)
    await deliverSmsCode(phone, code)
    const provider = (process.env.SMS_PROVIDER || 'log').toLowerCase()
    const remoteConfigured =
      (provider === 'tencent' && tencentSmsConfigured()) ||
      (provider === 'aliyun' && aliyunSmsConfigured()) ||
      (provider !== 'log' && (tencentSmsConfigured() || aliyunSmsConfigured()))
    return {
      ok: true,
      ttl: ttlSec,
      ...(SHOW_SMS_CODE && !remoteConfigured ? { mockCode: code } : {}),
    }
  } catch (err) {
    const status = statusOf(err)
    if (status >= 500) console.error('[auth][sms] send failed', err)
    return { status, error: status >= 500 ? '验证码发送失败，请稍后重试' : (err as Error).message }
  }
}

export type VerifySmsSuccess = {
  user: ReturnType<typeof publicUser>
  token: string
  expiresAt: string
  isNewUser: boolean
}

export async function verifySmsCode(
  phoneRaw: string,
  code: string,
  displayName?: string,
  ip = 'unknown',
): Promise<VerifySmsSuccess | AuthServiceError> {
  const phone = normalizePhone(phoneRaw)
  const trimmed = code.trim()
  if (!phone || !trimmed) return { status: 400, error: '请输入手机号与验证码' }

  const existing = await findUserByPhone(phone)
  if (existing && (await isAiPersonaUser(existing.id))) {
    return { status: 403, error: '该账号不可登录' }
  }

  try {
    if (!(await verifyOtp(phone, trimmed, ip))) return { status: 401, error: '验证码错误或已过期' }
    const { user, isNew } = await upsertUserByPhone(phone, displayName)
    const session = await createSession(user.id)
    return {
      user: publicUser(user),
      token: session.token,
      expiresAt: session.expiresAt,
      isNewUser: isNew,
    }
  } catch (err) {
    const status = statusOf(err)
    if (status >= 500) console.error('[auth][sms] verify failed', err)
    return { status, error: status >= 500 ? '验证失败，请稍后重试' : (err as Error).message }
  }
}

export async function getMe(token: string | null) {
  if (!token) return { status: 401, error: '未登录' } as AuthServiceError
  const user = await getUserByToken(token)
  if (!user) return { status: 401, error: '登录已过期' } as AuthServiceError
  return { user: publicUser(user) }
}

export async function logout(token: string | null) {
  if (token) await revokeToken(token)
  return { ok: true as const }
}
