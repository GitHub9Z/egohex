import {
  createSession,
  createUserWithPassword,
  findUserByPhone,
  isAiPersonaUser,
  setUserPassword,
} from './store'
import { verifyOtp } from './otp'
import { hashPassword, validatePasswordStrength, verifyPassword } from './password'
import { normalizePhone } from './phone'
import type { AccountUser } from './types'
import { MINUTE, rateLimit } from '@server/rateLimit'

export type AuthServiceError = { status: number; error: string; codeRequired?: boolean }

function publicUser(user: AccountUser) {
  return {
    id: user.id,
    phoneMasked: user.phoneMasked,
    displayName: user.displayName,
    createdAt: user.createdAt,
  }
}

export async function getPhoneRegistrationStatus(
  phoneRaw: string,
  ip = 'unknown',
): Promise<{ mode: 'login' | 'register' } | AuthServiceError> {
  if (!(await rateLimit(`phone-status:ip:${ip}`, 60, 10 * MINUTE))) {
    return { status: 429, error: '请求过于频繁，请稍后再试' }
  }
  const phone = normalizePhone(phoneRaw)
  if (!phone) return { status: 400, error: '请输入有效的中国大陆手机号' }
  const user = await findUserByPhone(phone)
  if (user?.passwordHash) return { mode: 'login' }
  return { mode: 'register' }
}

export type PasswordLoginSuccess = {
  user: ReturnType<typeof publicUser>
  token: string
  expiresAt: string
  isNewUser: boolean
}

/**
 * 已设过密码：校验密码登录。
 * 新号注册、或老账号首次设密码：必须带短信验证码，证明手机号归属，防止抢注与接管。
 */
export async function loginOrRegisterWithPassword(
  phoneRaw: string,
  password: string,
  displayName?: string,
  smsCode?: string,
  ip = 'unknown',
): Promise<PasswordLoginSuccess | AuthServiceError> {
  const phone = normalizePhone(phoneRaw)
  if (!phone) return { status: 400, error: '请输入有效的中国大陆手机号' }

  const pwdErr = validatePasswordStrength(password)
  if (pwdErr) return { status: 400, error: pwdErr }

  if (
    !(await rateLimit(`pwd:phone:${phone}`, 10, 10 * MINUTE)) ||
    !(await rateLimit(`pwd:ip:${ip}`, 40, 10 * MINUTE))
  ) {
    return { status: 429, error: '尝试次数过多，请 10 分钟后再试' }
  }

  const existing = await findUserByPhone(phone)
  if (existing && (await isAiPersonaUser(existing.id))) {
    return { status: 403, error: '该账号不可登录' }
  }

  if (existing?.passwordHash) {
    if (!verifyPassword(password, existing.passwordHash)) {
      return { status: 401, error: '手机号或密码错误' }
    }
    const session = await createSession(existing.id)
    return {
      user: publicUser(existing),
      token: session.token,
      expiresAt: session.expiresAt,
      isNewUser: false,
    }
  }

  const code = smsCode?.trim()
  if (!code) {
    return { status: 400, error: '请先获取并填写短信验证码', codeRequired: true }
  }
  let codeOk = false
  try {
    codeOk = await verifyOtp(phone, code, ip)
  } catch (e) {
    const status = (e as Error & { status?: number }).status ?? 500
    return { status, error: e instanceof Error ? e.message : '验证失败' }
  }
  if (!codeOk) return { status: 401, error: '验证码错误或已过期', codeRequired: true }

  const passwordHash = hashPassword(password)
  if (!existing) {
    const user = await createUserWithPassword(phone, passwordHash, displayName)
    const session = await createSession(user.id)
    return { user: publicUser(user), token: session.token, expiresAt: session.expiresAt, isNewUser: true }
  }

  await setUserPassword(existing.id, passwordHash)
  const session = await createSession(existing.id)
  return {
    user: publicUser(existing),
    token: session.token,
    expiresAt: session.expiresAt,
    isNewUser: false,
  }
}
