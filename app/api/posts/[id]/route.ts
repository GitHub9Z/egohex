import { NextResponse } from 'next/server'
import { deletePost, getPost, recordPostView, updatePost } from '@server/social/posts'
import { clientIp, errorResponse, optionalUser, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const { id } = await ctx.params
    await recordPostView(id, viewer?.id ?? null, clientIp(req)).catch(() => {})
    return NextResponse.json({ post: await getPost(id, viewer?.id ?? null) })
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

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = (await req.json().catch(() => ({}))) as {
      body?: string
      format?: 'text' | 'markdown' | 'html'
      images?: string[]
      visibility?: 'public' | 'friends'
    }
    const post = await updatePost((await ctx.params).id, user.id, body)
    return NextResponse.json({ post })
  } catch (e) {
    return errorResponse(e)
  }
}
