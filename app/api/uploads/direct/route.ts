import { NextResponse } from 'next/server'
import { createDirectUploadTicket, isDirectContentType, type DirectUploadKind } from '@server/uploads/store'
import { requireUploadUser } from '@server/uploads/auth'
import { errorResponse } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const user = await requireUploadUser(req)
    const body = (await req.json().catch(() => ({}))) as {
      kind?: DirectUploadKind
      contentType?: string
      size?: number
    }
    const kind = body.kind
    if (kind !== 'post' && kind !== 'video') {
      return NextResponse.json({ error: 'kind 必须是 post 或 video' }, { status: 400 })
    }
    const contentType = String(body.contentType ?? '').toLowerCase()
    if (!isDirectContentType(kind, contentType)) {
      return NextResponse.json(
        { error: kind === 'video' ? '仅支持 MP4 或 WebM 视频' : '不支持的图片格式' },
        { status: 400 },
      )
    }
    const size = Number(body.size)
    if (!Number.isFinite(size) || size <= 0) {
      return NextResponse.json({ error: '文件大小无效' }, { status: 400 })
    }
    return NextResponse.json(await createDirectUploadTicket(user.id, kind, contentType, size))
  } catch (e) {
    return errorResponse(e)
  }
}
