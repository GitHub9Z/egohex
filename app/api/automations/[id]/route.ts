import { NextResponse } from 'next/server'
import { deleteTask, getTask, updateTask } from '@server/automation/tasks'
import type { AutomationDraft } from '@/types/automation'
import { errorResponse, fail, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const { id } = await ctx.params
    const task = await getTask(id)
    if (!task || task.userId !== user.id) fail(404, '任务不存在')
    const body = await readJson<Partial<AutomationDraft> & { time: string }>(req)
    return NextResponse.json({ task: await updateTask(user.id, id, body, task) })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    await deleteTask(user.id, (await ctx.params).id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
