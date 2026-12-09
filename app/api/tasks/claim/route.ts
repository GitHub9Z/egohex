import { NextResponse } from 'next/server'
import { requireUser } from '@server/http'
import { claimTask, type TaskId } from '@server/tasks/rewards'
import { clientIp } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  if (!(await rateLimit(`task-claim:${clientIp(req)}`, 20, MINUTE))) {
    return NextResponse.json({ error: '请求过于频繁' }, { status: 429 })
  }
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: '请先登录' }, { status: 401 })
  const body = (await req.json().catch(() => ({}))) as { taskId?: TaskId }
  if (!body.taskId) return NextResponse.json({ error: '缺少任务' }, { status: 400 })
  try {
    return NextResponse.json(await claimTask(user.id, body.taskId))
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '领取失败' }, { status: 400 })
  }
}
