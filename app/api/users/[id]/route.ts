import { NextResponse } from 'next/server'
import { getProfileView } from '@server/social/profile'
import { errorResponse, fail, optionalUser, requireMongo } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const { id } = await ctx.params
    const view = await getProfileView(id, viewer?.id ?? null)
    if (!view) fail(404, '用户不存在')
    return NextResponse.json(view)
  } catch (e) {
    return errorResponse(e)
  }
}
