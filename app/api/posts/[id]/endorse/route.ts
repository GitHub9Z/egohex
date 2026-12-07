import { NextResponse } from 'next/server'
import { endorsePost } from '@server/social/posts'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json({ post: await endorsePost((await ctx.params).id, user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}
