import { NextResponse } from 'next/server'
import { getDb } from '@server/db/mongo'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const card = await (await getDb()).collection('user_cards').findOne({ userId: user.id })
    return NextResponse.json({ hideFollowStats: Boolean(card?.hideFollowStats) })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function PUT(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ hideFollowStats?: boolean }>(req)
    await (await getDb()).collection('user_cards').updateOne(
      { userId: user.id },
      { $set: { hideFollowStats: Boolean(body.hideFollowStats), updatedAt: new Date().toISOString() } },
    )
    return NextResponse.json({ ok: true, hideFollowStats: Boolean(body.hideFollowStats) })
  } catch (e) {
    return errorResponse(e)
  }
}
