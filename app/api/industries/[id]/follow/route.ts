import { NextResponse } from 'next/server'
import { setIndustryFollow } from '@server/industry/follows'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const followed = await setIndustryFollow(user.id, (await ctx.params).id, true)
    return NextResponse.json({ followed })
  } catch (e) { return errorResponse(e) }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const followed = await setIndustryFollow(user.id, (await ctx.params).id, false)
    return NextResponse.json({ followed })
  } catch (e) { return errorResponse(e) }
}
