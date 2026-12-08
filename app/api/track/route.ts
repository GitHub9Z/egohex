import { NextResponse } from 'next/server'
import { recordAnalyticsEvent } from '@server/analytics/events'
import { clientIp, optionalUser } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type TrackBody = { type?: string; path?: string; meta?: Record<string, unknown> }

/** 埋点入口：允许未登录（只有登录态才带 userId），限流后静默丢弃 */
export async function POST(req: Request) {
  const ip = clientIp(req)
  if (!(await rateLimit(`track:${ip}`, 300, MINUTE))) {
    return NextResponse.json({ ok: true })
  }
  const body = (await req.json().catch(() => ({}))) as TrackBody
  if (!body.type) return NextResponse.json({ ok: false }, { status: 400 })

  const user = await optionalUser(req).catch(() => null)
  await recordAnalyticsEvent({
    userId: user?.id ?? null,
    type: String(body.type),
    path: body.path ? String(body.path) : '',
    meta: body.meta,
    ip,
    ua: req.headers.get('user-agent') ?? '',
  })
  return NextResponse.json({ ok: true })
}
