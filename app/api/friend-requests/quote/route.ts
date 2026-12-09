import { NextResponse } from 'next/server'
import { paidConnectPrice } from '@server/network/friendRequests'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    await requireUser(req)
    const toId = new URL(req.url).searchParams.get('toId') ?? ''
    if (!toId) return NextResponse.json({ error: '缺少目标用户' }, { status: 400 })
    return NextResponse.json({ amount: await paidConnectPrice(toId), currency: 'EHC' })
  } catch (e) {
    return errorResponse(e)
  }
}
