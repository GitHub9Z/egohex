import { NextResponse } from 'next/server'
import { contestView } from '@server/games/contest'
import { getPost } from '@server/social/posts'
import { errorResponse, optionalUser, requireMongo } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const { id } = await ctx.params
    await getPost(id, viewer?.id ?? null)
    return NextResponse.json({ contest: await contestView(id, viewer?.id ?? null) })
  } catch (e) {
    return errorResponse(e)
  }
}
