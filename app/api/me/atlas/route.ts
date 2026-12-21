import { NextResponse } from 'next/server'
import { errorResponse, requireMongo, requireUser } from '@server/http'
import { rewardedAtlas } from '@server/pet/rewards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const { id } = await requireUser(req)
    const summary = new URL(req.url).searchParams.get('summary') === '1'
    return NextResponse.json(await rewardedAtlas(id, summary), {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (e) {
    return errorResponse(e)
  }
}
