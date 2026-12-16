import { NextResponse } from 'next/server'
import { listMyWitnesses } from '@server/industry/events'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json({ items: await listMyWitnesses(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}
