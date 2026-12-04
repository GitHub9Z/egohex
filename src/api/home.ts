import { loadStoredToken } from '@/lib/authStorage'
import type { Person } from '@/types/person'

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export async function fetchHomePeople(): Promise<Person[]> {
  const res = await fetch('/api/home/people', { headers: authHeaders() })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `加载人脉失败 (${res.status})`)
  }
  const data = (await res.json()) as { people?: Person[] }
  return data.people ?? []
}