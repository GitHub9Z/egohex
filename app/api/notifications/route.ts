import { NextResponse } from 'next/server'
import { listNotifications, unreadNotificationCount } from '@server/social/notifications'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    if (new URL(req.url).searchParams.get('count') === '1') {
      return NextResponse.json({ unread: await unreadNotificationCount(user.id) })
    }
    return NextResponse.json({ notifications: await listNotifications(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}
