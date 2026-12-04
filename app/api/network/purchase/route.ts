import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { executeNetworkPurchase } from '@server/network/purchase'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as { targetUserId?: string }
  const targetUserId = body.targetUserId?.trim()
  if (!targetUserId) return NextResponse.json({ error: '缺少 targetUserId' }, { status: 400 })

  try {
    const result = await executeNetworkPurchase(user.id, targetUserId)
    return NextResponse.json(result)
  } catch (e) {
    const message = e instanceof Error ? e.message : '解锁失败'
    const status =
      message.includes('余额不足') ? 402 : message.includes('已是好友') ? 409 : 400
    return NextResponse.json({ error: message }, { status })
  }
}