import { NextResponse } from 'next/server'
import { listIndustryEvents } from '@server/industry/events'
import { errorResponse, optionalUser, requireMongo } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    await optionalUser(req)
    const industryId = new URL(req.url).searchParams.get('industryId') || ''
    return NextResponse.json({ events: await listIndustryEvents(industryId, 30) })
  } catch (error) {
    return errorResponse(error)
  }
}
