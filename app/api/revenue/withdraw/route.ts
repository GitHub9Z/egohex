import { NextResponse } from 'next/server'
import { withdrawRevenue } from '@server/sponsors/store'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ amount?: number; account?: string }>(req)
    return NextResponse.json(await withdrawRevenue(user.id, Number(body.amount) || 0, body.account ?? ''))
  } catch (e) {
    return errorResponse(e)
  }
}
