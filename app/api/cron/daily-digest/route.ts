import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { runAutomationTick } from '@server/automation/scheduler'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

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
 * 手动或外部定时触发统一调度（人设日报 + 用户任务）：
 * curl -H "Authorization: Bearer $CRON_SECRET" \
 *   -X POST "https://egohex.com/api/cron/daily-digest?force=1"
 * force 忽略时间点（仍保证每任务每天一篇），dry 只统计不生成。
 */
async function handle(req: Request) {
  if (!process.env.CRON_SECRET?.trim()) {
    return NextResponse.json({ error: 'CRON_SECRET 未配置' }, { status: 503 })
  }
  if (!authorized(req)) return NextResponse.json({ error: '未授权' }, { status: 401 })

  const url = new URL(req.url)
  const result = await runAutomationTick({
    force: url.searchParams.get('force') === '1',
    dryRun: url.searchParams.get('dry') === '1',
  })
  return NextResponse.json(result)
}

export async function GET(req: Request) {
  return handle(req)
}

export async function POST(req: Request) {
  return handle(req)
}
