import { NextResponse } from 'next/server'
import { completeVideoUpload } from '@server/uploads/store'
import { errorResponse } from '@server/http'
import { requireUploadUser } from '@server/uploads/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const user = await requireUploadUser(req)
    const body = (await req.json().catch(() => ({}))) as { id?: string }
    if (!body.id) return NextResponse.json({ error: '缺少上传记录' }, { status: 400 })
    return NextResponse.json(await completeVideoUpload(user.id, body.id))
  } catch (e) {
    return errorResponse(e)
  }
}
