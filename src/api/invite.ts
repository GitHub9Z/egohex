import { loadStoredToken } from '@/lib/authStorage'
import { mockCreateInviteLink, mockFetchInviteMeta } from '@/lib/mockAuth'
import { useMockAuth } from '@/api/auth'

export async function createInviteLink(): Promise<{ url: string }> {
  if (useMockAuth) return mockCreateInviteLink()
  const token = loadStoredToken()
  const res = await fetch('/api/invite', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || '生成邀请失败')
  }
  return (await res.json()) as { url: string }
}

export async function fetchInviteMeta(token: string): Promise<{ inviterName: string }> {
  if (useMockAuth) return mockFetchInviteMeta(token)
  const res = await fetch(`/api/invite/${encodeURIComponent(token)}`)
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || '邀请无效')
  }
  return (await res.json()) as { inviterName: string }
}