import { NextResponse } from 'next/server'
import { resolveLlmConfig } from '@server/llm/config'
import { createTask, listTasks, normalizeDraft } from '@server/automation/tasks'
import type { AutomationDraft } from '@/types/automation'
import { errorResponse, fail, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json({ tasks: await listTasks(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    if (!resolveLlmConfig().apiKey) fail(503, '服务端未配置 LLM key，自动化任务暂不可用')
    const body = await readJson<AutomationDraft & { time: string }>(req)
    const task = await createTask(user.id, normalizeDraft(body))
    return NextResponse.json({ task })
  } catch (e) {
    return errorResponse(e)
  }
}
