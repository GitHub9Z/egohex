import { loadStoredToken } from '@/lib/authStorage'
import type { UserCard } from '@/types/userCard'

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export async function fetchUserCardRemote(): Promise<UserCard | null> {
  const res = await fetch('/api/profile/card', { headers: authHeaders() })
  if (res.status === 401) throw new Error('未登录')
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `加载名片失败 (${res.status})`)
  }
  const data = (await res.json()) as { card: UserCard | null }
  window.dispatchEvent(new Event('egohex:check-tasks'))
  return data.card
}

export async function saveUserCardRemote(card: UserCard): Promise<UserCard> {
  const res = await fetch('/api/profile/card', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(card),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `保存名片失败 (${res.status})`)
  }
  const data = (await res.json()) as { card: UserCard }
  return data.card
}
