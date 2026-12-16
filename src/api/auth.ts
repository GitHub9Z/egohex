import type { AccountOption, PhoneAuthMode, PhoneAuthResult, SmsVerifyResult, UserProfile } from '@/types/auth'
import { loadStoredToken } from '@/lib/authStorage'
import { api } from './http'

async function parseError(res: Response) {
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  throw new Error(body.error || `请求失败 (${res.status})`)
}

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function fetchPhoneAuthMode(phone: string): Promise<PhoneAuthMode> {
  const data = await api<{ mode: PhoneAuthMode }>('/api/auth/phone/status', { body: { phone } })
  return data.mode
}

/** 开发环境（AUTH_SHOW_SMS_CODE）会返回 mockCode，便于本地走通注册 */
export async function sendSmsCode(phone: string): Promise<{ ttl: number; mockCode?: string }> {
  return api<{ ttl: number; mockCode?: string }>('/api/auth/sms/send', { body: { phone } })
}

export async function loginWithSmsCode(
  phone: string,
  code: string,
  displayName?: string,
): Promise<SmsVerifyResult> {
  return api<SmsVerifyResult>('/api/auth/sms/verify', { body: { phone, code, displayName } })
}

export async function fetchEmailAuthMode(email: string): Promise<PhoneAuthMode> {
  const data = await api<{ mode: PhoneAuthMode }>('/api/auth/email/status', { body: { email } })
  return data.mode
}

export async function sendEmailCode(email: string): Promise<{ ttl: number; mockCode?: string }> {
  return api<{ ttl: number; mockCode?: string }>('/api/auth/email/send', { body: { email } })
}

export async function loginWithEmailCode(
  email: string,
  code: string,
  displayName?: string,
): Promise<PhoneAuthResult> {
  return api<PhoneAuthResult>('/api/auth/email/verify', { body: { email, code, displayName } })
}

export async function fetchMe(): Promise<UserProfile> {
  const res = await fetch('/api/auth/me', { headers: authHeaders() })
  if (!res.ok) await parseError(res)
  const data = (await res.json()) as { user: UserProfile }
  return data.user
}

export async function logoutApi(): Promise<void> {
  const res = await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() })
  if (!res.ok) await parseError(res)
}


export async function selectLoginAccount(ticket: string, accountId: string): Promise<PhoneAuthResult> {
  return api<PhoneAuthResult>('/api/auth/account/select', { body: { ticket, accountId } })
}

export async function createLoginAccount(ticket: string, displayName?: string): Promise<PhoneAuthResult> {
  return api<PhoneAuthResult>('/api/auth/account/create', { body: { ticket, displayName } })
}

export async function fetchMyAccounts(): Promise<{ accounts: AccountOption[]; currentId: string }> {
  return api<{ accounts: AccountOption[]; currentId: string }>('/api/auth/accounts')
}

export async function switchAccount(accountId: string): Promise<PhoneAuthResult> {
  return api<PhoneAuthResult>('/api/auth/switch', { body: { accountId } })
}

export async function createAnotherAccount(displayName?: string): Promise<PhoneAuthResult> {
  return api<PhoneAuthResult>('/api/auth/account/create', { body: { displayName } })
}

export async function deactivateAccount(): Promise<void> {
  await api('/api/auth/deactivate', { method: 'POST' })
}
