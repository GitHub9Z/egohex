import { NextResponse } from 'next/server'
import { toggleCommentLike } from '@server/social/posts'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string; commentId: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const { id, commentId } = await ctx.params
    return NextResponse.json(await toggleCommentLike(id, commentId, user.id))
  } catch (e) {
    return errorResponse(e)
  }
}
