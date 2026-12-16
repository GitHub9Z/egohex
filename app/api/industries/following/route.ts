import { NextResponse } from 'next/server'
import { listIndustryFollows } from '@server/industry/follows'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json({ industryIds: await listIndustryFollows(user.id) })
  } catch (e) { return errorResponse(e) }
}
