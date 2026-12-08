import { NextResponse } from 'next/server'
import { getGrant, feishuConfigured } from '@server/feishu/oauth'
import { countChunks } from '@server/feishu/knowledge'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const grant = await getGrant(user.id)
    return NextResponse.json({
      configured: feishuConfigured(),
      connected: Boolean(grant),
      name: grant?.name ?? '',
      spaceName: grant?.spaceName ?? '',
      spaceId: grant?.spaceId ?? '',
      syncedAt: grant?.syncedAt ?? null,
      chunks: grant ? await countChunks(user.id) : 0,
    })
  } catch (e) {
    return errorResponse(e)
  }
}
