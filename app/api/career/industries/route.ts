import { NextResponse } from 'next/server'
import { optionalUser, requireMongo } from '@server/http'
import { industryRanking } from '@server/career'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const industries = await industryRanking(viewer?.id ?? null)
    return NextResponse.json({ industries })
  } catch {
    return NextResponse.json({ industries: [] })
  }
}
