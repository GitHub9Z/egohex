import { NextResponse } from 'next/server'
import { getRevenueWallet } from '@server/sponsors/store'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json(await getRevenueWallet(user.id))
  } catch (e) {
    return errorResponse(e)
  }
}
