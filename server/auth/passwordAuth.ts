import { createSession, findUserByPhone, upsertUserByPhone } from './store'
import * as fileStore from './store-file'
import * as mongoStore from './store-mongo'
import { mongoEnabled } from '@server/db/mongo'
import { hashPassword, validatePasswordStrength, verifyPassword } from './password'
import { normalizePhone } from './phone'
import type { AccountUser } from './types'

export type AuthServiceError = { status: number; error: string }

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
): Promise<{ mode: 'login' | 'register' } | AuthServiceError> {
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

export async function loginOrRegisterWithPassword(
  phoneRaw: string,
  password: string,
  displayName?: string,
): Promise<PasswordLoginSuccess | AuthServiceError> {
  const phone = normalizePhone(phoneRaw)
  if (!phone) return { status: 400, error: '请输入有效的中国大陆手机号' }

  const pwdErr = validatePasswordStrength(password)
  if (pwdErr) return { status: 400, error: pwdErr }

  const existing = await findUserByPhone(phone)

  if (!existing) {
    const passwordHash = hashPassword(password)
    const impl = mongoEnabled() ? mongoStore : fileStore
    const user = await impl.createUserWithPassword(phone, passwordHash, displayName)
    const session = await createSession(user.id)
    return {
      user: publicUser(user),
      token: session.token,
      expiresAt: session.expiresAt,
      isNewUser: true,
    }
  }

  if (!existing.passwordHash) {
    const passwordHash = hashPassword(password)
    const impl = mongoEnabled() ? mongoStore : fileStore
    await impl.setUserPassword(existing.id, passwordHash)
    const session = await createSession(existing.id)
    return {
      user: publicUser(existing),
      token: session.token,
      expiresAt: session.expiresAt,
      isNewUser: false,
    }
  }

  if (!verifyPassword(password, existing.passwordHash)) {
    return { status: 401, error: '密码错误' }
  }

  if (displayName?.trim()) {
    await upsertUserByPhone(phone, displayName)
    const refreshed = await findUserByPhone(phone)
    if (!refreshed) return { status: 500, error: '登录失败' }
    const session = await createSession(refreshed.id)
    return {
      user: publicUser(refreshed),
      token: session.token,
      expiresAt: session.expiresAt,
      isNewUser: false,
    }
  }

  const session = await createSession(existing.id)
  return {
    user: publicUser(existing),
    token: session.token,
    expiresAt: session.expiresAt,
    isNewUser: false,
  }
}