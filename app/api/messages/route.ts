import { NextResponse } from 'next/server'
import { listInboxThreads } from '@server/messages/repository'
import { listIncomingRequests } from '@server/messages/requests'
import { toClientDmThread } from '@server/sanitize/clientFacing'
import { errorResponse, requireUser } from '@server/http'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    const user = await requireUser(req)
    const [threads, requests] = await Promise.all([listInboxThreads(user.id), listIncomingRequests(user.id)])
    return NextResponse.json({ threads: threads.map(toClientDmThread), requestCount: requests.length })
  } catch (e) {
    return errorResponse(e)
  }
}
