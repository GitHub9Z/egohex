import { NextResponse } from 'next/server'
import { followUser, unfollowUser } from '@server/social/follows'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    await followUser(user.id, (await ctx.params).id)
    return NextResponse.json({ ok: true, following: true })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    await unfollowUser(user.id, (await ctx.params).id)
    return NextResponse.json({ ok: true, following: false })
  } catch (e) {
    return errorResponse(e)
  }
}
