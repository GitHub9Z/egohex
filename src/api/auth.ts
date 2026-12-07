import type { PhoneAuthMode, PhoneAuthResult, UserProfile } from '@/types/auth'
import { loadStoredToken } from '@/lib/authStorage'
import { api, ApiError } from './http'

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

export async function loginWithPhonePassword(
  phone: string,
  password: string,
  displayName?: string,
  code?: string,
): Promise<PhoneAuthResult> {
  return api<PhoneAuthResult>('/api/auth/password', {
    body: { phone, password, displayName, ...(code ? { code } : {}) },
  })
}

export function isCodeRequiredError(e: unknown): boolean {
  return e instanceof ApiError && Boolean(e.data.codeRequired)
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
