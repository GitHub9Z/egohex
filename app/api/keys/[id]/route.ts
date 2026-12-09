import { NextResponse } from 'next/server'
import { revokeApiKey } from '@server/apiKeys/store'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const ok = await revokeApiKey(user.id, (await ctx.params).id)
    if (!ok) return NextResponse.json({ error: 'Key 不存在或已撤销' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
