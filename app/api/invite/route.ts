import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { createInvite } from '@server/invite/repository'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  try {
    const invite = await createInvite(user.id, user.displayName)
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? 'localhost:3000'
    const proto =
      req.headers.get('x-forwarded-proto') ??
      (new URL(req.url).protocol === 'https:' ? 'https' : 'http')
    const url = `${proto}://${host}/invite/${invite.token}`
    return NextResponse.json({ url, token: invite.token })
  } catch (e) {
    const message = e instanceof Error ? e.message : '生成邀请失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}