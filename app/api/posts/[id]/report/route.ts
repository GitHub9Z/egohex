import { NextResponse } from 'next/server'
import { reportPost } from '@server/moderation/store'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ reason?: string }>(req)
    await reportPost((await ctx.params).id, user.id, body.reason ?? '')
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
