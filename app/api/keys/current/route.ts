import { NextResponse } from 'next/server'
import { ensureApiKey } from '@server/apiKeys/store'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json(await ensureApiKey(user.id))
  } catch (e) {
    return errorResponse(e)
  }
}
