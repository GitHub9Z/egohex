import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { fetchAdminOverview } from '@server/admin/overview'
import { clientIp } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  // 默认口令较弱，按 IP 限流把暴力尝试压到每分钟几次
  if (!(await rateLimit(`admin-overview:${clientIp(req)}`, 10, MINUTE))) {
    return NextResponse.json({ error: '尝试过于频繁，请稍后再试' }, { status: 429 })
  }
  if (!verifyAdminRequest(req)) return adminUnauthorized()

  try {
    const overview = await fetchAdminOverview()
    return NextResponse.json(overview)
  } catch (e) {
    const message = e instanceof Error ? e.message : '加载失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
