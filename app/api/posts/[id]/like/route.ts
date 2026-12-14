import { NextResponse } from 'next/server'
import { likePost, unlikePost } from '@server/social/posts'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const influence = await likePost((await ctx.params).id, user.id)
    return NextResponse.json({ ok: true, influence })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    await unlikePost((await ctx.params).id, user.id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
