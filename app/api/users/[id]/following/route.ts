import { NextResponse } from 'next/server'
import { listFollowPeople } from '@server/social/follows'
import { errorResponse, optionalUser, requireMongo } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const people = await listFollowPeople((await ctx.params).id, 'following', viewer?.id ?? null)
    return NextResponse.json({ people })
  } catch (e) {
    return errorResponse(e)
  }
}
