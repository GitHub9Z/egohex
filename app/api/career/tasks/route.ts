import { NextResponse } from 'next/server'
import { requireMongo, requireUser, errorResponse } from '@server/http'
import { industryTasks } from '@server/career/tasks'
import { careerForCard } from '@server/career'
import { getUserCard } from '@server/profile/cardRepository'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const tasks = await industryTasks(user.id)
    const card = await getUserCard(user.id)
    const career = card ? await careerForCard(card) : null
    return NextResponse.json({ ...tasks, career })
  } catch (e) {
    return errorResponse(e)
  }
}
