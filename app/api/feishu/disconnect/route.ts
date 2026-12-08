import { NextResponse } from 'next/server'
import { deleteGrant } from '@server/feishu/oauth'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function DELETE(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    await deleteGrant(user.id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
