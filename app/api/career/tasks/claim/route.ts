import { NextResponse } from 'next/server'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'
import { claimIndustryTask } from '@server/career/tasks'
import { careerForCard } from '@server/career'
import { getUserCard } from '@server/profile/cardRepository'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ taskId?: string }>(req)
    const tasks = await claimIndustryTask(user.id, body.taskId)
    const card = await getUserCard(user.id)
    const career = card ? await careerForCard(card) : null
    return NextResponse.json({ ...tasks, career })
  } catch (e) {
    return errorResponse(e)
  }
}
