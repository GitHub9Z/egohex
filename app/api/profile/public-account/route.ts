import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { mongoEnabled } from '@server/db/mongo'
import { disablePublicAccount, enablePublicAccount } from '@server/profile/publicAccount'
import { toClientUserCard } from '@server/sanitize/clientFacing'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  if (!mongoEnabled()) {
    return NextResponse.json({ error: 'MongoDB 未配置' }, { status: 503 })
  }
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as { action?: string }

  try {
    const card = body.action === 'disable' ? await disablePublicAccount(user.id) : await enablePublicAccount(user.id)
    return NextResponse.json({ card: toClientUserCard(card) })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '操作失败' }, { status: 400 })
  }
}
