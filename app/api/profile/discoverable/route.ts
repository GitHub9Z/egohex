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
    return NextResponse.json({ discoverable: card?.discoverable !== false })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function PUT(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ discoverable?: boolean }>(req)
    await (await getDb()).collection('user_cards').updateOne(
      { userId: user.id },
      { $set: { discoverable: Boolean(body.discoverable), updatedAt: new Date().toISOString() } },
    )
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
