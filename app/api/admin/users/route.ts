import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { listAdminUsers } from '@server/admin/inspect'
import { clientIp } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!(await rateLimit(`admin-users:${clientIp(req)}`, 30, MINUTE))) {
    return NextResponse.json({ error: '请求过于频繁' }, { status: 429 })
  }
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  const url = new URL(req.url)
  const users = await listAdminUsers(url.searchParams.get('q') ?? '', Number(url.searchParams.get('limit')) || 40)
  return NextResponse.json({ users })
}
