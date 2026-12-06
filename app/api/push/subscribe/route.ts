import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { mongoEnabled } from '@server/db/mongo'
import { pushConfigured } from '@server/push/config'
import { savePushSubscription, type PushSubscriptionPayload } from '@server/push/repository'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  if (!pushConfigured()) {
    return NextResponse.json({ error: '推送未配置' }, { status: 503 })
  }
  if (!mongoEnabled()) {
    return NextResponse.json({ error: '推送存储未配置' }, { status: 503 })
  }

  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as { subscription?: PushSubscriptionPayload }
  if (!body.subscription?.endpoint || !body.subscription?.keys?.p256dh || !body.subscription?.keys?.auth) {
    return NextResponse.json({ error: '无效的订阅' }, { status: 400 })
  }

  try {
    await savePushSubscription(user.id, body.subscription, req.headers.get('user-agent') ?? undefined)
    return NextResponse.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : '保存订阅失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}