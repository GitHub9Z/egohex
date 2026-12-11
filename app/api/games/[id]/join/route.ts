import { NextResponse } from 'next/server'
import { joinContest } from '@server/games/contest'
import { getPost } from '@server/social/posts'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const { id } = await ctx.params
    await getPost(id, user.id)
    return NextResponse.json({ contest: await joinContest(id, user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}
