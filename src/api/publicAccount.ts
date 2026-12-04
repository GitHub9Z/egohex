import { loadStoredToken } from '@/lib/authStorage'
import type { UserCard } from '@/types/userCard'

export type PublicAccountQuote = {
  fee: number
  networkValue: number
  platformFee: number
  netToSystem: number
  buyerBalance: number
  canAfford: boolean
  isPublic: boolean
}

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export async function fetchPublicAccountQuote(): Promise<PublicAccountQuote> {
  const res = await fetch('/api/profile/public-account', { headers: authHeaders() })
  if (res.status === 401) throw new Error('未登录')
  const body = (await res.json().catch(() => ({}))) as { quote?: PublicAccountQuote; error?: string }
  if (!res.ok) throw new Error(body.error || '加载失败')
  if (!body.quote) throw new Error('加载失败')
  return body.quote
}

export async function enablePublicAccount(): Promise<{
  quote: PublicAccountQuote
  card: UserCard
  buyerBalance: number
}> {
  const res = await fetch('/api/profile/public-account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ action: 'enable' }),
  })
  const body = (await res.json().catch(() => ({}))) as {
    quote?: PublicAccountQuote
    card?: UserCard
    buyerBalance?: number
    error?: string
  }
  if (!res.ok) throw new Error(body.error || '解锁失败')
  if (!body.card || body.buyerBalance == null || !body.quote) throw new Error('解锁失败')
  return { quote: body.quote, card: body.card, buyerBalance: body.buyerBalance }
}

export async function disablePublicAccountRemote(): Promise<UserCard> {
  const res = await fetch('/api/profile/public-account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ action: 'disable' }),
  })
  const body = (await res.json().catch(() => ({}))) as { card?: UserCard; error?: string }
  if (!res.ok) throw new Error(body.error || '关闭失败')
  if (!body.card) throw new Error('关闭失败')
  return body.card
}