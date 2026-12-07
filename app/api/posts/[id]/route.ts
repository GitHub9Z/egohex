import { NextResponse } from 'next/server'
import { deletePost, getPost } from '@server/social/posts'
import { errorResponse, optionalUser, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    return NextResponse.json({ post: await getPost((await ctx.params).id, viewer?.id ?? null) })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    await deletePost((await ctx.params).id, user.id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
