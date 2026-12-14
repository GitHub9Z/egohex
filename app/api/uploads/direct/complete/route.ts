import { NextResponse } from 'next/server'
import { completeDirectUpload } from '@server/uploads/store'
import { requireUploadUser } from '@server/uploads/auth'
import { errorResponse } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const user = await requireUploadUser(req)
    const body = (await req.json().catch(() => ({}))) as { id?: string }
    if (!body.id) return NextResponse.json({ error: '缺少上传记录' }, { status: 400 })
    return NextResponse.json(await completeDirectUpload(user.id, body.id))
  } catch (e) {
    return errorResponse(e)
  }
}
