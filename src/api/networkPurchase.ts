import { loadStoredToken } from '@/lib/authStorage'

export type PurchaseSplitLine = {
  userId: string
  name: string
  amount: number
  role: 'inviter' | 'path' | 'target'
}

export type PurchaseQuote = {
  targetUserId: string
  targetName: string
  price: number
  pathUserIds: string[]
  pathNames: string[]
  splits: PurchaseSplitLine[]
  buyerBalance: number
  canAfford: boolean
}

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export async function fetchEcoinBalance(): Promise<number> {
  const res = await fetch('/api/ecoin/balance', { headers: authHeaders() })
  if (res.status === 401) throw new Error('未登录')
  if (!res.ok) throw new Error('余额加载失败')
  const data = (await res.json()) as { balance: number }
  return data.balance
}

export async function fetchPurchaseQuote(targetUserId: string): Promise<PurchaseQuote> {
  const res = await fetch(
    `/api/network/purchase/quote?targetId=${encodeURIComponent(targetUserId)}`,
    { headers: authHeaders() },
  )
  if (res.status === 401) throw new Error('未登录')
  const body = (await res.json().catch(() => ({}))) as { quote?: PurchaseQuote; error?: string }
  if (!res.ok) throw new Error(body.error || '无法获取报价')
  if (!body.quote) throw new Error('无法获取报价')
  return body.quote
}

export async function purchaseNetworkAccess(targetUserId: string): Promise<{
  purchaseId: string
  quote: PurchaseQuote
  buyerBalance: number
}> {
  const res = await fetch('/api/network/purchase', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ targetUserId }),
  })
  const body = (await res.json().catch(() => ({}))) as {
    purchaseId?: string
    quote?: PurchaseQuote
    buyerBalance?: number
    error?: string
  }
  if (res.status === 401) throw new Error('未登录')
  if (!res.ok) throw new Error(body.error || '解锁失败')
  if (!body.quote || body.buyerBalance == null) throw new Error('解锁失败')
  return {
    purchaseId: body.purchaseId ?? '',
    quote: body.quote,
    buyerBalance: body.buyerBalance,
  }
}