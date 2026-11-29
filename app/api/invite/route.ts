import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { createInvite } from '@server/invite/repository'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const invite = await createInvite(user.id, user.displayName)
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? 'localhost:3000'
  const proto = req.headers.get('x-forwarded-proto') ?? 'http'
  const url = `${proto}://${host}/invite/${invite.token}`

  return NextResponse.json({ url, token: invite.token })
}