import { NextResponse } from 'next/server'
import { optionalUser, requireMongo } from '@server/http'
import { industryOverview } from '@server/career'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const industryId = new URL(req.url).searchParams.get('industryId')
    const overview = await industryOverview(viewer?.id ?? null, industryId)
    return NextResponse.json({ overview })
  } catch {
    return NextResponse.json({ overview: null })
  }
}
