import { NextResponse } from 'next/server'
import { errorResponse, requireMongo, requireUser } from '@server/http'
import { sharePost } from '@server/social/posts'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    await sharePost((await ctx.params).id, user.id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
