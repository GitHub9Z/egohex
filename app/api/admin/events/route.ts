import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { listAdminEvents } from '@server/admin/inspect'
import { clientIp } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!(await rateLimit(`admin-events:${clientIp(req)}`, 40, MINUTE))) {
    return NextResponse.json({ error: '请求过于频繁' }, { status: 429 })
  }
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  const url = new URL(req.url)
  const events = await listAdminEvents({
    userId: url.searchParams.get('userId') ?? undefined,
    type: url.searchParams.get('type') ?? undefined,
    limit: Number(url.searchParams.get('limit')) || 100,
  })
  return NextResponse.json({ events })
}
