import { NextResponse } from 'next/server'
import { getInbox, getInboxUnreadCount } from '@server/messages/inbox'
import { listInboxThreads } from '@server/messages/repository'
import { toClientDmThread } from '@server/sanitize/clientFacing'
import { errorResponse, requireUser } from '@server/http'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    const user = await requireUser(req)
    const params = new URL(req.url).searchParams
    if (params.get('count') === '1') {
      return NextResponse.json({ unreadCount: await getInboxUnreadCount(user.id) })
    }
    if (params.get('view') === 'inbox') return NextResponse.json(await getInbox(user.id))

    // Older clients fetch incoming DM requests separately.
    const all = await listInboxThreads(user.id)
    const threads = all.filter((t) => t.access !== 'incoming_pending').map(toClientDmThread)
    return NextResponse.json({ threads, requestCount: all.length - threads.length })
  } catch (e) {
    return errorResponse(e)
  }
}
