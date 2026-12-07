import { NextResponse } from 'next/server'
import { getPost, setServiceStatus } from '@server/social/posts'
import { errorResponse, fail, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

/** 作者开关服务博客：接单中 / 已结束 */
export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const { status } = await readJson<{ status: string }>(req)
    if (status !== 'open' && status !== 'closed') fail(400, '未知状态')
    const { id } = await ctx.params
    await setServiceStatus(id, user.id, status)
    return NextResponse.json({ post: await getPost(id, user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}
