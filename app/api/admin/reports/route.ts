import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { listReports, reviewReport } from '@server/moderation/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  return NextResponse.json({ reports: await listReports() })
}

export async function PATCH(req: Request) {
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  const body = (await req.json().catch(() => ({}))) as { id?: string; action?: 'hide' | 'mute' | 'dismiss' }
  if (!body.id || !body.action) return NextResponse.json({ error: '参数错误' }, { status: 400 })
  try {
    return NextResponse.json(await reviewReport(body.id, body.action))
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '操作失败' }, { status: 400 })
  }
}
