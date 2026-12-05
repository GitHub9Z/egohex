import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { removePushSubscription } from '@server/push/repository'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as { endpoint?: string }
  if (!body.endpoint?.trim()) {
    return NextResponse.json({ error: '缺少 endpoint' }, { status: 400 })
  }

  await removePushSubscription(user.id, body.endpoint.trim())
  return NextResponse.json({ ok: true })
}