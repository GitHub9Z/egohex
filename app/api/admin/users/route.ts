import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { miniPlayers } from '@server/admin/miniPlayers'
import { adminUsersPage } from '@server/admin/inspect'
import { clientIp } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!(await rateLimit(`admin-users:${clientIp(req)}`, 30, MINUTE))) {
    return NextResponse.json({ error: '请求过于频繁' }, { status: 429 })
  }
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  const params = new URL(req.url).searchParams
  const read = (name: string) => params.get(name)?.trim() || undefined
  const source = read('source')
  const query = {
    q: read('q'),
    sort: read('sort'),
    period: read('period'),
    badge: read('badge'),
    pet: read('pet'),
    page: Number(read('page')),
    limit: Number(read('limit')),
  }
  const result =
    source === 'wechat' || source === 'douyin'
      ? await miniPlayers(query, new Date(), source)
      : await adminUsersPage(query)
  return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } })
}
