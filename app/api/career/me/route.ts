import { NextResponse } from 'next/server'
import { careerForCard } from '@server/career'
import { ensureUserCard } from '@server/profile/ensureCard'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const card = await ensureUserCard(user)
    return NextResponse.json({ career: await careerForCard(card) })
  } catch (e) {
    return errorResponse(e)
  }
}

