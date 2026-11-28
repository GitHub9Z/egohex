import type { UserProfile, VerifySmsResult } from '@/types/auth'
import { loadStoredToken } from '@/lib/authStorage'
import { mockFetchMe, mockLogoutApi, mockSendSmsCode, mockVerifySmsCode } from '@/lib/mockAuth'

const useMockAuth = process.env.NEXT_PUBLIC_AUTH_MOCK !== 'false'

async function parseError(res: Response) {
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  throw new Error(body.error || `请求失败 (${res.status})`)
}

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function sendSmsCode(phone: string): Promise<{ ttl: number; mockCode?: string }> {
  if (useMockAuth) return mockSendSmsCode(phone)
  const res = await fetch('/api/auth/sms/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  })
  if (!res.ok) await parseError(res)
  return (await res.json()) as { ttl: number; mockCode?: string }
}

export async function verifySmsCode(
  phone: string,
  code: string,
  displayName?: string,
): Promise<VerifySmsResult> {
  if (useMockAuth) return mockVerifySmsCode(phone, code, displayName)
  const res = await fetch('/api/auth/sms/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, code, displayName }),
  })
  if (!res.ok) await parseError(res)
  return (await res.json()) as VerifySmsResult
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