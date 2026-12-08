import { NextResponse } from 'next/server'
import { syncSpace } from '@server/feishu/knowledge'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ spaceId?: string; spaceName?: string }>(req)
    const spaceId = String(body.spaceId ?? '').trim()
    if (!spaceId) return NextResponse.json({ error: '请选择知识库空间' }, { status: 400 })
    const result = await syncSpace(user.id, spaceId, String(body.spaceName ?? '').trim())
    return NextResponse.json({ ok: true, ...result })
  } catch (e) {
    return errorResponse(e)
  }
}
