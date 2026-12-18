import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { backfillFormerAiUserEvents } from '@server/industry/events'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret) return false
  const header = req.headers.get('authorization') ?? ''
  if (!header.toLowerCase().startsWith('bearer ')) return false
  const token = Buffer.from(header.slice(7).trim())
  const expected = Buffer.from(secret)
  return token.length === expected.length && timingSafeEqual(token, expected)
}

/**
 * 回填原 AI / 行业自动化账号未进时间轴的博客事件：
 * curl -H "Authorization: Bearer $CRON_SECRET" \
 *   -X POST "https://www.egohex.com/api/cron/backfill-events?limit=80"
 */
async function handle(req: Request) {
  if (!process.env.CRON_SECRET?.trim()) {
    return NextResponse.json({ error: 'CRON_SECRET 未配置' }, { status: 503 })
  }
  if (!authorized(req)) return NextResponse.json({ error: '未授权' }, { status: 401 })

  const url = new URL(req.url)
  const limit = Number(url.searchParams.get('limit') || 80)
  const result = await backfillFormerAiUserEvents({
    limit: Number.isFinite(limit) ? limit : 80,
  })
  return NextResponse.json(result)
}

export async function GET(req: Request) {
  return handle(req)
}

export async function POST(req: Request) {
  return handle(req)
}
