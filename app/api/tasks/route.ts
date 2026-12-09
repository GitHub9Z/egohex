import { NextResponse } from 'next/server'
import { requireUser } from '@server/http'
import { listTaskStatus } from '@server/tasks/rewards'
import { clientIp } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!(await rateLimit(`tasks:${clientIp(req)}`, 60, MINUTE))) {
    return NextResponse.json({ error: '请求过于频繁' }, { status: 429 })
  }
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: '请先登录' }, { status: 401 })
  return NextResponse.json({ tasks: await listTaskStatus(user.id) })
}
