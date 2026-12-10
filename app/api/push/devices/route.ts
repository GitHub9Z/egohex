import { NextResponse } from 'next/server'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { errorResponse, readJson, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type DeviceDoc = { token: string; userId: string; platform: string; updatedAt: string }

export async function POST(req: Request) {
  try {
    if (!mongoEnabled()) return NextResponse.json({ ok: false }, { status: 503 })
    const user = await requireUser(req)
    const body = await readJson<{ token?: string; platform?: string }>(req)
    const token = (body.token ?? '').trim()
    if (!token) return NextResponse.json({ error: '缺少推送 token' }, { status: 400 })
    const db = await getDb()
    await db.collection<DeviceDoc>('push_devices').updateOne(
      { token },
      {
        $set: {
          token,
          userId: user.id,
          platform: body.platform === 'ios' ? 'ios' : 'android',
          updatedAt: new Date().toISOString(),
        },
      },
      { upsert: true },
    )
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
