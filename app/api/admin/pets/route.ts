import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { petMetrics } from '@server/admin/pets'
import { clientIp, errorResponse } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!(await rateLimit(`admin-pets:${clientIp(req)}`, 20, MINUTE))) {
    return NextResponse.json({ error: '操作过于频繁，请稍后重试' }, { status: 429 })
  }
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  try {
    return NextResponse.json(await petMetrics())
  } catch (e) {
    return errorResponse(e)
  }
}
