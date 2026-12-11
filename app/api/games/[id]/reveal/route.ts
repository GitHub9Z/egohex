import { NextResponse } from 'next/server'
import { revealGame } from '@server/games/play'
import { errorResponse, optionalUser, requireMongo } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const { id } = await ctx.params
    return NextResponse.json(await revealGame(id, viewer?.id ?? null))
  } catch (e) {
    return errorResponse(e)
  }
}
