import { NextResponse } from 'next/server'
import { industryOverview } from '@server/career'
import { industryTrend } from '@server/industry/events'
import { optionalUser, requireMongo } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const industryId = new URL(req.url).searchParams.get('industryId')
    const overview = await industryOverview(viewer?.id ?? null, industryId)
    if (!overview) return NextResponse.json({ points: [], events: [] })
    const points = await industryTrend(overview.industryId, { months: overview.months, replacementPct: overview.replacementPct })
    return NextResponse.json({ points })
  } catch {
    return NextResponse.json({ points: [] })
  }
}
