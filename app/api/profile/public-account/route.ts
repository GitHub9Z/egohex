import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { mongoEnabled } from '@server/db/mongo'
import {
  disablePublicAccount,
  enablePublicAccount,
  quotePublicAccount,
} from '@server/profile/publicAccount'
import { toClientUserCard } from '@server/sanitize/clientFacing'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  if (!mongoEnabled()) {
    return NextResponse.json({ error: 'MongoDB 未配置' }, { status: 503 })
  }
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  try {
    const quote = await quotePublicAccount(user.id)
    return NextResponse.json({ quote })
  } catch (e) {
    const message = e instanceof Error ? e.message : '加载失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  if (!mongoEnabled()) {
    return NextResponse.json({ error: 'MongoDB 未配置' }, { status: 503 })
  }
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as { action?: string }

  try {
    if (body.action === 'disable') {
      const card = await disablePublicAccount(user.id)
      return NextResponse.json({ card: toClientUserCard(card) })
    }
    const result = await enablePublicAccount(user.id)
    return NextResponse.json(result)
  } catch (e) {
    const message = e instanceof Error ? e.message : '操作失败'
    const status = message.includes('余额不足') ? 402 : 400
    return NextResponse.json({ error: message }, { status })
  }
}