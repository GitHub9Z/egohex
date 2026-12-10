import { NextResponse } from 'next/server'
import { adminUnauthorized, verifyAdminRequest } from '@server/admin/auth'
import { listSponsors, saveSponsors, type SponsorDoc } from '@server/sponsors/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  return NextResponse.json({ sponsors: await listSponsors() })
}

export async function PUT(req: Request) {
  if (!verifyAdminRequest(req)) return adminUnauthorized()
  const body = (await req.json().catch(() => ({}))) as { sponsors?: SponsorDoc[] }
  if (!Array.isArray(body.sponsors)) return NextResponse.json({ error: '参数错误' }, { status: 400 })
  const clean = body.sponsors.map((s) => ({
    id: String(s.id).slice(0, 40),
    name: String(s.name).slice(0, 40),
    logo: String(s.logo).slice(0, 200),
    perRead: Math.max(0, Math.round((Number(s.perRead) || 0) * 100) / 100),
    perLike: Math.max(0, Math.round((Number(s.perLike) || 0) * 100) / 100),
    active: s.active !== false,
  }))
  return NextResponse.json({ sponsors: await saveSponsors(clean) })
}
