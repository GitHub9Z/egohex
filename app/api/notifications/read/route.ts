import { NextResponse } from 'next/server'
import { markAllNotificationsRead } from '@server/social/notifications'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    await markAllNotificationsRead(user.id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
