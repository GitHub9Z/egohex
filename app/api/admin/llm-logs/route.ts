import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { getLlmCallLog, listLlmCallLogs, llmUsageSummary, logTime } from '@server/llm/logger'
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
    const from = logTime(url.searchParams.get('from'))
    const until = logTime(url.searchParams.get('until'))
    const page = Number(url.searchParams.get('page') || 1)
    if (
      (url.searchParams.get('from') && !from) ||
      (url.searchParams.get('until') && !until) ||
      (from && until && from >= until) ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 10_000_000
    ) {
      return NextResponse.json({ error: '请检查起止时间和页码' }, { status: 400 })
    }
    const query = {
      purpose: url.searchParams.get('purpose') ?? undefined,
      status: url.searchParams.get('status') ?? undefined,
      q: url.searchParams.get('q') ?? undefined,
      limit: Number(url.searchParams.get('limit') || 80),
      page,
      from,
      until,
    }
    const logs = await listLlmCallLogs(query)
    if (url.searchParams.get('summary') === '1') {
      const usage = await llmUsageSummary(query)
      return NextResponse.json({
        usage,
        logs: logs.map(
          ({ id, createdAt, purpose, model, status, durationMs, userPrompt, error, meta, httpStatus }) => ({
            id,
            createdAt,
            purpose,
            model,
            status,
            durationMs,
            httpStatus,
            totalTokens: meta?.totalTokens,
            summary: (error || userPrompt || '').slice(0, 100),
          }),
        ),
      })
    }
    return NextResponse.json({ logs })
  } catch (e) {
    const message = e instanceof Error ? e.message : '加载失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
