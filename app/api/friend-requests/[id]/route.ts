import { NextResponse } from 'next/server'
import { respondFriendRequest, withdrawFriendRequest } from '@server/network/friendRequests'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ action?: 'accept' | 'reject' }>(req)
    const res = await respondFriendRequest((await ctx.params).id, user.id, body.action === 'accept')
    return NextResponse.json(res)
  } catch (e) {
    return errorResponse(e)
  }
}


export async function DELETE(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json(await withdrawFriendRequest((await ctx.params).id, user.id))
  } catch (e) {
    return errorResponse(e)
  }
}
