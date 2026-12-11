import { NextResponse } from 'next/server'
import { claimDailyTask } from '@server/tasks/daily'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ taskId?: string }>(req)
    return NextResponse.json(await claimDailyTask(user.id, body.taskId))
  } catch (e) {
    return errorResponse(e)
  }
}
