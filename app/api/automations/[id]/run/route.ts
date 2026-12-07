import { NextResponse } from 'next/server'
import { runTask } from '@server/automation/run'
import { getTask } from '@server/automation/tasks'
import { errorResponse, fail, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/** mode=preview 只生成不发布；默认 publish。两者都受频率限制 */
export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const { id } = await ctx.params
    const task = await getTask(id)
    if (!task || task.userId !== user.id) fail(404, '任务不存在')
    const mode = new URL(req.url).searchParams.get('mode') === 'preview' ? 'preview' : 'publish'
    const result = await runTask(task, { mode })
    if (!result.ok) fail(400, result.error)
    return NextResponse.json(result)
  } catch (e) {
    return errorResponse(e)
  }
}
