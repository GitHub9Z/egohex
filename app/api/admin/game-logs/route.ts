import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { gameLogs } from '@server/admin/gameLogs'
import { clientIp, errorResponse } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!(await rateLimit(`admin-game-logs:${clientIp(req)}`, 30, MINUTE))) {
    return NextResponse.json({ error: '操作过于频繁，请稍后重试' }, { status: 429 })
  }
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  try {
    const params = new URL(req.url).searchParams
    const read = (key: string) => params.get(key)?.trim() || undefined
    const result = await gameLogs({
      q: read('q'),
      source: read('source'),
      userId: read('userId'),
      track: read('track'),
      status: read('status'),
      period: read('period'),
      page: Number(read('page')),
    })
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
