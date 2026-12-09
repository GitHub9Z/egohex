import { NextResponse } from 'next/server'
import { authorizeUrl, feishuConfigured } from '@server/feishu/oauth'
import { errorResponse, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    if (!feishuConfigured()) {
      return NextResponse.json({ error: '飞书应用未配置' }, { status: 503 })
    }
    const user = await requireUser(req)
    return NextResponse.json({ url: authorizeUrl(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}
