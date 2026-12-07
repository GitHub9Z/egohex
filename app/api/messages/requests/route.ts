import { NextResponse } from 'next/server'
import { listIncomingRequestThreads } from '@server/messages/repository'
import { errorResponse, requireUser } from '@server/http'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    const user = await requireUser(req)
    return NextResponse.json({ requests: await listIncomingRequestThreads(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}
