import { NextResponse } from 'next/server'
import { askGame } from '@server/games/play'
import { clientIp, errorResponse, fail, optionalUser, readJson, requireMongo } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const { id } = await ctx.params
    const body = await readJson<{ question?: string; history?: unknown }>(req)
    const key = viewer?.id ?? `ip:${clientIp(req)}`
    if (!(await rateLimit(`game:ask:${id}:${key}`, 30, 10 * MINUTE))) fail(429, '问得太快了，休息一下')
    const result = await askGame(id, viewer?.id ?? null, body.question, body.history)
    return NextResponse.json(result)
  } catch (e) {
    return errorResponse(e)
  }
}
