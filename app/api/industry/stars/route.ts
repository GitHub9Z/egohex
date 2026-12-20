import { NextResponse } from 'next/server'
import { getPetWallet } from '@server/pet/store'
import { listMyStars } from '@server/industry/events'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const stars = await listMyStars(user.id)
    const { available, spent } = await getPetWallet(user.id, stars.items.length)
    return NextResponse.json({ ...stars, available, spent })
  } catch (e) {
    return errorResponse(e)
  }
}
