import type { PhoneAuthMode, PhoneAuthResult, UserProfile } from '@/types/auth'
import { loadStoredToken } from '@/lib/authStorage'

async function parseError(res: Response) {
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  throw new Error(body.error || `请求失败 (${res.status})`)
}

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function fetchPhoneAuthMode(phone: string): Promise<PhoneAuthMode> {
  const res = await fetch('/api/auth/phone/status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  })
  if (!res.ok) await parseError(res)
  const data = (await res.json()) as { mode: PhoneAuthMode }
  return data.mode
}

export async function loginWithPhonePassword(
  phone: string,
  password: string,
  displayName?: string,
): Promise<PhoneAuthResult> {
  const res = await fetch('/api/auth/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password, displayName }),
  })
  if (!res.ok) await parseError(res)
  return (await res.json()) as PhoneAuthResult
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