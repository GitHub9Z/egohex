import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { setUserBadges } from '@server/admin/badges'
import { getAdminUserDetail } from '@server/admin/inspect'
import { clientIp, errorResponse, readJson } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/** PUT { badges: UserBadgeInput[] } — 全量覆盖该用户的身份标签 */
export async function PUT(req: Request, ctx: Ctx) {
  try {
    if (!(await rateLimit(`admin-badges:${clientIp(req)}`, 30, MINUTE))) {
      return NextResponse.json({ error: '请求过于频繁' }, { status: 429 })
    }
    if (!verifyAdminRequest(req)) return adminUnauthorized()
    const { id } = await ctx.params
    const body = await readJson<{ badges?: unknown }>(req)
    const badges = await setUserBadges(id, body.badges ?? [])
    const detail = await getAdminUserDetail(id)
    return NextResponse.json({ badges, user: detail })
  } catch (e) {
    return errorResponse(e)
  }
}
