import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { quoteNetworkPurchase } from '@server/network/purchase'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const url = new URL(req.url)
  const targetId = url.searchParams.get('targetId')?.trim()
  if (!targetId) return NextResponse.json({ error: '缺少 targetId' }, { status: 400 })

  try {
    const quote = await quoteNetworkPurchase(user.id, targetId)
    return NextResponse.json({ quote })
  } catch (e) {
    const message = e instanceof Error ? e.message : '无法报价'
    const status = message.includes('已是好友') ? 409 : 400
    return NextResponse.json({ error: message }, { status })
  }
}