import { NextResponse } from 'next/server'
import { resetApiKey } from '@server/apiKeys/store'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json({ key: await resetApiKey(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}
