import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { listInboxThreads } from '@server/messages/repository'
import { toClientDmThread } from '@server/sanitize/clientFacing'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  try {
    const threads = await listInboxThreads(user.id)
    return NextResponse.json({ threads: threads.map(toClientDmThread) })
  } catch (e) {
    const message = e instanceof Error ? e.message : '加载私信失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}