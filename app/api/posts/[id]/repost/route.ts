import { NextResponse } from 'next/server'
import { createRepost } from '@server/social/posts'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const post = await createRepost((await ctx.params).id, user.id)
    return NextResponse.json({ post })
  } catch (e) {
    return errorResponse(e)
  }
}
