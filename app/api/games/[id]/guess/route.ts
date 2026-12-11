import { NextResponse } from 'next/server'
import { guessWord } from '@server/games/play'
import { clientIp, errorResponse, fail, optionalUser, readJson, requireMongo } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const { id } = await ctx.params
    const body = await readJson<{ guess?: string }>(req)
    const key = viewer?.id ?? `ip:${clientIp(req)}`
    if (!(await rateLimit(`game:guess:${id}:${key}`, 60, 10 * MINUTE))) fail(429, '猜得太快了，休息一下')
    const result = await guessWord(id, viewer?.id ?? null, body.guess)
    return NextResponse.json(result)
  } catch (e) {
    return errorResponse(e)
  }
}
