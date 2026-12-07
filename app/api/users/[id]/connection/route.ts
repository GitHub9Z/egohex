import { NextResponse } from 'next/server'
import { clearDmRequest } from '@server/messages/requests'
import { disconnectUsers } from '@server/network/repository'
import { errorResponse, fail, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

/** 删除好友：断开一度关系，并收回已接受的消息请求 */
export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const user = await requireUser(req)
    const { id } = await ctx.params
    if (id === user.id) fail(400, '不能删除自己')
    const removed = await disconnectUsers(user.id, id)
    await clearDmRequest(user.id, id)
    return NextResponse.json({ ok: true, removed })
  } catch (e) {
    return errorResponse(e)
  }
}
