import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { getLlmCallLog, listLlmCallLogs } from '@server/llm/logger'
import { clientIp } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  if (!(await rateLimit(`admin-llm-logs:${clientIp(req)}`, 30, MINUTE))) {
    return NextResponse.json({ error: '尝试过于频繁，请稍后再试' }, { status: 429 })
  }
  if (!verifyAdminRequest(req)) return adminUnauthorized()

  try {
    const url = new URL(req.url)
    const id = url.searchParams.get('id')?.trim()
    if (id) {
      const log = await getLlmCallLog(id)
      if (!log) return NextResponse.json({ error: '未找到' }, { status: 404 })
      return NextResponse.json({ log })
    }
    const logs = await listLlmCallLogs({
      purpose: url.searchParams.get('purpose') ?? undefined,
      status: url.searchParams.get('status') ?? undefined,
      q: url.searchParams.get('q') ?? undefined,
      limit: Number(url.searchParams.get('limit') || 80),
    })
    if (url.searchParams.get('summary') === '1') {
      return NextResponse.json({ logs: logs.map(({ id, createdAt, purpose, model, status, durationMs, userPrompt, error }) => ({
        id, createdAt, purpose, model, status, durationMs, summary: (error || userPrompt || '').slice(0, 100),
      })) })
    }
    return NextResponse.json({ logs })
  } catch (e) {
    const message = e instanceof Error ? e.message : '加载失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
