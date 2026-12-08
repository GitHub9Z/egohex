import { NextResponse } from 'next/server'
import { listPostReaders } from '@server/social/posts'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json({ readers: await listPostReaders((await ctx.params).id, user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}
