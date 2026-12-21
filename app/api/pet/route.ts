import { NextResponse } from 'next/server'
import { errorResponse, requireMongo, requireUser } from '@server/http'
import { getUserPet } from '@server/pet/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json({ userId: user.id, ...await getUserPet(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}

// Stale clients must not spend Star on retired products.
export function POST() {
  return NextResponse.json({ error: '旧版宠物商店已关闭，请刷新后前往我的小喷友' }, { status: 410 })
}

export const PUT = POST
