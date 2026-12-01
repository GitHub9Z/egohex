import { loadStoredToken } from '@/lib/authStorage'
import type { Person } from '@/types/person'

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export async function fetchNetworkPeople(): Promise<Person[]> {
  const res = await fetch('/api/network', { headers: authHeaders() })
  if (res.status === 401) throw new Error('未登录')
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `加载人脉失败 (${res.status})`)
  }
  const data = (await res.json()) as { people: Person[] }
  return data.people ?? []
}

export async function acceptInvite(token: string): Promise<Person[]> {
  const res = await fetch(`/api/invite/${encodeURIComponent(token)}/accept`, {
    method: 'POST',
    headers: authHeaders(),
  })
  if (res.status === 401) throw new Error('未登录')
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `接受邀请失败 (${res.status})`)
  }
  const data = (await res.json()) as { people?: Person[] }
  return data.people ?? []
}
