import { NextResponse } from 'next/server'
import { publicInfluenceFor } from '@server/career'
import { errorResponse, requireMongo, requireUser } from '@server/http'
import { getPetWallet } from '@server/pet/store'
import { followStats } from '@server/social/follows'
import type { MyProfileSummary } from '@/types/profileView'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const { id } = await requireUser(req)
    const [wallet, influence, follows] = await Promise.all([
      getPetWallet(id),
      publicInfluenceFor(id),
      followStats(id),
    ])
    return NextResponse.json<MyProfileSummary>(
      { userId: id, availableStars: wallet.available, influence, ...follows },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (e) {
    return errorResponse(e)
  }
}
