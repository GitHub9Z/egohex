import { NextResponse } from 'next/server'
import { errorResponse, requireMongo, requireUser } from '@server/http'
import { recordCareerEvent } from '@server/career'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    await recordCareerEvent(user.id, 'share', (await ctx.params).id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
