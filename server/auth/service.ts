import { createSession, getUserByToken, revokeToken, upsertUserByPhone } from './store'
import { issueOtp, verifyOtp } from './otp'
import { deliverSmsCode } from './smsDeliver'
import { normalizePhone } from './phone'
import { tencentSmsConfigured } from './tencentSms'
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

export async function sendSmsCode(
  phoneRaw: string,
): Promise<{ ok: true; ttl: number; mockCode?: string } | AuthServiceError> {
  const phone = normalizePhone(phoneRaw)
  if (!phone) return { status: 400, error: '请输入有效的中国大陆手机号' }

  try {
    const { code, ttlSec } = await issueOtp(phone)
    await deliverSmsCode(phone, code)
    const useTencent = tencentSmsConfigured() && (process.env.SMS_PROVIDER || 'log') !== 'log'
    return {
      ok: true,
      ttl: ttlSec,
      ...(SHOW_SMS_CODE && !useTencent ? { mockCode: code } : {}),
    }
  } catch (err) {
    const status = (err as Error & { status?: number }).status ?? 500
    const message = err instanceof Error ? err.message : '发送失败'
    return { status, error: message }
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
): Promise<VerifySmsSuccess | AuthServiceError> {
  const phone = normalizePhone(phoneRaw)
  const trimmed = code.trim()
  if (!phone || !trimmed) return { status: 400, error: '请输入手机号与验证码' }
  if (!(await verifyOtp(phone, trimmed))) return { status: 401, error: '验证码错误或已过期' }

  try {
    const { user, isNew } = await upsertUserByPhone(phone, displayName)
    const session = await createSession(user.id)
    return {
      user: publicUser(user),
      token: session.token,
      expiresAt: session.expiresAt,
      isNewUser: isNew,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : '验证失败'
    return { status: 500, error: message }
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