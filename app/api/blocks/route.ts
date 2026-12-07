import { NextResponse } from 'next/server'
import { resolvePeople } from '@server/network/people'
import { toClientPerson } from '@server/sanitize/clientFacing'
import { listBlockedIds } from '@server/social/blocks'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const ids = await listBlockedIds(user.id)
    const map = await resolvePeople(ids)
    const people = ids.map((id) => map.get(id)).filter((p) => p !== undefined).map(toClientPerson)
    return NextResponse.json({ people })
  } catch (e) {
    return errorResponse(e)
  }
}
