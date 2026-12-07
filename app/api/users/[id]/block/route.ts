import { NextResponse } from 'next/server'
import { findUserById } from '@server/auth/store'
import { blockUser, unblockUser } from '@server/social/blocks'
import { errorResponse, fail, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const { id } = await ctx.params
    if (id === user.id) fail(400, '不能屏蔽自己')
    if (!(await findUserById(id))) fail(404, '用户不存在')
    await blockUser(user.id, id)
    return NextResponse.json({ ok: true, blocked: true })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    await unblockUser(user.id, (await ctx.params).id)
    return NextResponse.json({ ok: true, blocked: false })
  } catch (e) {
    return errorResponse(e)
  }
}
