import { NextResponse } from 'next/server'
import { createVideoUploadTicket } from '@server/uploads/store'
import { errorResponse } from '@server/http'
import { requireUploadUser } from '@server/uploads/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_VIDEO_BYTES = 120 * 1024 * 1024

export async function POST(req: Request) {
  try {
    const user = await requireUploadUser(req)
    const body = (await req.json().catch(() => ({}))) as { contentType?: string; size?: number }
    const contentType = String(body.contentType ?? '').toLowerCase()
    if (contentType !== 'video/mp4' && contentType !== 'video/webm') {
      return NextResponse.json({ error: '仅支持 MP4 或 WebM 视频' }, { status: 400 })
    }
    if (!Number.isFinite(body.size) || (body.size ?? 0) <= 0) {
      return NextResponse.json({ error: '视频大小无效' }, { status: 400 })
    }
    if ((body.size ?? 0) > MAX_VIDEO_BYTES) {
      return NextResponse.json({ error: '视频不能超过 120MB' }, { status: 413 })
    }
    return NextResponse.json(await createVideoUploadTicket(user.id, contentType))
  } catch (e) {
    return errorResponse(e)
  }
}
