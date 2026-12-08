import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { getAdminUserDetail } from '@server/admin/inspect'
import { clientIp } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  if (!(await rateLimit(`admin-user:${clientIp(req)}`, 40, MINUTE))) {
    return NextResponse.json({ error: '请求过于频繁' }, { status: 429 })
  }
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  const detail = await getAdminUserDetail((await ctx.params).id)
  if (!detail) return NextResponse.json({ error: '用户不存在' }, { status: 404 })
  return NextResponse.json({ user: detail })
}
