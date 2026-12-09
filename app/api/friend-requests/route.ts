import { NextResponse } from 'next/server'
import { listFriendRequests, sendFriendRequest, type FriendRequestType } from '@server/network/friendRequests'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json({ requests: await listFriendRequests(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ toUserId?: string; type?: FriendRequestType; note?: string }>(req)
    const toUserId = String(body.toUserId ?? '').trim()
    if (!toUserId) return NextResponse.json({ error: '缺少目标用户' }, { status: 400 })
    const type: FriendRequestType = body.type === 'paid' ? 'paid' : 'free'
    const request = await sendFriendRequest(user.id, toUserId, type, body.note)
    return NextResponse.json({ request })
  } catch (e) {
    return errorResponse(e)
  }
}

