import { NextResponse } from 'next/server'
import { DAY, rateLimit } from '@server/rateLimit'
import { isUploadKind, saveUpload, saveVideoUpload, UPLOAD_MAX_BYTES } from '@server/uploads/store'
import { errorResponse, fail, optionalUser, requireMongo } from '@server/http'
import { userByApiKey } from '@server/apiKeys/store'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    requireMongo()
    const auth = req.headers.get('authorization') ?? ''
    const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : ''
    const sessionUser = await optionalUser(req)
    const keyUser = sessionUser || !token ? null : await userByApiKey(token)
    const user = sessionUser ?? (keyUser ? { id: keyUser.userId } : null)
    if (!user) fail(401, '未登录')
    if (!(await rateLimit(`upload:${user.id}`, 80, DAY))) fail(429, '今天上传的图片太多了')
    const form = await req.formData().catch(() => null)
    const file = form?.get('file')
    const kind = form?.get('kind')
    if (!isUploadKind(kind)) fail(400, '未知的图片用途')
    if (!(file instanceof Blob)) fail(400, '请选择文件')
    const video = kind === 'video'
    if (!video && file.size > UPLOAD_MAX_BYTES) fail(413, '图片不能超过 6MB')
    const saved = video
      ? await saveVideoUpload(user.id, Buffer.from(await file.arrayBuffer()))
      : await saveUpload(user.id, kind, Buffer.from(await file.arrayBuffer()))
    return NextResponse.json(saved)
  } catch (e) {
    return errorResponse(e)
  }
}
