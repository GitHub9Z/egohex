import type { PhoneAuthMode, PhoneAuthResult, UserProfile } from '@/types/auth'
import { loadStoredToken } from '@/lib/authStorage'
import {
  mockFetchMe,
  mockLoginWithPassword,
  mockLogoutApi,
  mockPhoneAuthMode,
} from '@/lib/mockAuth'

export const useMockAuth = process.env.NEXT_PUBLIC_AUTH_MOCK !== 'false'

async function parseError(res: Response) {
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  throw new Error(body.error || `请求失败 (${res.status})`)
}

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function fetchPhoneAuthMode(phone: string): Promise<PhoneAuthMode> {
  if (useMockAuth) return mockPhoneAuthMode(phone)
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
  if (useMockAuth) return mockLoginWithPassword(phone, password, displayName)
  const res = await fetch('/api/auth/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password, displayName }),
  })
  if (!res.ok) await parseError(res)
  return (await res.json()) as PhoneAuthResult
}

export async function fetchMe(): Promise<UserProfile> {
  if (useMockAuth) return mockFetchMe()
  const res = await fetch('/api/auth/me', { headers: authHeaders() })
  if (!res.ok) await parseError(res)
  const data = (await res.json()) as { user: UserProfile }
  return data.user
}

export async function logoutApi(): Promise<void> {
  if (useMockAuth) return mockLogoutApi()
  const res = await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() })
  if (!res.ok) await parseError(res)
}