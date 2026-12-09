import { NextResponse } from 'next/server'
import { optionalUser } from '@server/http'
import { authorizeUrl, feishuConfigured } from '@server/feishu/oauth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!feishuConfigured()) {
    return NextResponse.json({ error: '飞书应用未配置（FEISHU_APP_ID / SECRET / REDIRECT_URI）' }, { status: 503 })
  }
  const user = await optionalUser(req).catch(() => null)
  if (!user) {
    const base = process.env.FEISHU_REDIRECT_URI || req.url
    return NextResponse.redirect(new URL('/?auth=1', base))
  }
  return NextResponse.redirect(authorizeUrl(user.id))
}
