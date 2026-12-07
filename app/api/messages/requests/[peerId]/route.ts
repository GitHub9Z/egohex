import { NextResponse } from 'next/server'
import { respondDmRequest } from '@server/messages/requests'
import { errorResponse, fail, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ peerId: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const { peerId } = await ctx.params
    const { action } = await readJson<{ action: string }>(req)
    if (action !== 'accept' && action !== 'ignore') fail(400, '未知操作')
    await respondDmRequest(user.id, peerId, action)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
