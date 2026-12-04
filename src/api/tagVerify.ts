import { loadStoredToken } from '@/lib/authStorage'
import type { TagCategory } from '@/data/presetTags'
import type { TagItemLevel, UserTagMeta } from '@/types/tagMeta'

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export async function verifyTagRemote(
  category: TagCategory,
  tag: string,
): Promise<{ tagMeta: UserTagMeta; level: TagItemLevel }> {
  const res = await fetch('/api/profile/tag/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ category, tag }),
  })
  const body = (await res.json().catch(() => ({}))) as {
    error?: string
    tagMeta?: UserTagMeta
    level?: TagItemLevel
  }
  if (!res.ok) throw new Error(body.error || `认证失败 (${res.status})`)
  if (!body.tagMeta) throw new Error('认证失败')
  return { tagMeta: body.tagMeta, level: body.level ?? 1 }
}