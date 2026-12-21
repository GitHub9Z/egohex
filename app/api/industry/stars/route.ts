import { sparkHistory } from '@server/pet/history'
import { bonusStars } from '@/lib/starRewards'
import { starProgress } from '@server/pet/rewards'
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
    const [stars, progress] = await Promise.all([listMyStars(user.id), starProgress(user.id)])
    const { available, spent, market } = await getPetWallet(user.id, undefined, bonusStars(progress))
    const entries = await sparkHistory(user.id, progress, stars.items)
    return NextResponse.json(
      { entries, ...stars, progress, available, spent, market },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (e) {
    return errorResponse(e)
  }
}
