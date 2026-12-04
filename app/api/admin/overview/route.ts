import { NextResponse } from 'next/server'
import { adminTokenConfigured, adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { fetchAdminOverview } from '@server/admin/overview'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  if (!adminTokenConfigured()) {
    return NextResponse.json({ error: '服务端未配置 ADMIN_OPS_TOKEN' }, { status: 503 })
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