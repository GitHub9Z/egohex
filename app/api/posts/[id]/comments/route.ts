import { NextResponse } from 'next/server'
import { addComment, listComments } from '@server/social/posts'
import { errorResponse, optionalUser, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    return NextResponse.json({ comments: await listComments((await ctx.params).id, viewer?.id ?? null) })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ body: string; parentId: string }>(req)
    const comment = await addComment((await ctx.params).id, user.id, String(body.body ?? ''), body.parentId)
    return NextResponse.json({ comment })
  } catch (e) {
    return errorResponse(e)
  }
}
