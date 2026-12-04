import { loadStoredToken } from '@/lib/authStorage'
import type { DmMessage, DmPeer, DmThread } from '@/types/messages'

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export async function fetchDmThreads(): Promise<DmThread[]> {
  const res = await fetch('/api/messages', { headers: authHeaders() })
  if (res.status === 401) throw new Error('未登录')
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `加载私信失败 (${res.status})`)
  }
  const data = (await res.json()) as { threads: DmThread[] }
  return data.threads ?? []
}

export async function fetchDmThread(peerId: string): Promise<{ peer: DmPeer; messages: DmMessage[] }> {
  const res = await fetch(`/api/messages/${encodeURIComponent(peerId)}`, { headers: authHeaders() })
  if (res.status === 401) throw new Error('未登录')
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `加载对话失败 (${res.status})`)
  }
  return (await res.json()) as { peer: DmPeer; messages: DmMessage[] }
}

export async function sendDmMessage(
  peerId: string,
  body: string,
): Promise<{ message: DmMessage; reply: DmMessage | null }> {
  const res = await fetch(`/api/messages/${encodeURIComponent(peerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ body }),
  })
  if (res.status === 401) throw new Error('未登录')
  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(payload.error || `发送失败 (${res.status})`)
  }
  const data = (await res.json()) as { message: DmMessage; reply?: DmMessage | null }
  return { message: data.message, reply: data.reply ?? null }
}