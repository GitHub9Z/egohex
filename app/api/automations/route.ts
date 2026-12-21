import { NextResponse } from 'next/server'
import { resolveLlmConfig } from '@server/llm/config'
import { createTask, hasUserTask, listTasks, normalizeDraft } from '@server/automation/tasks'
import type { AutomationDraft } from '@/types/automation'
import { errorResponse, fail, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    if (new URL(req.url).searchParams.get('exists') === '1') {
      return NextResponse.json({ exists: await hasUserTask(user.id) })
    }
    return NextResponse.json({ tasks: await listTasks(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<AutomationDraft & { time: string }>(req)
    const draft = normalizeDraft(body)
    if (!draft.agent && !resolveLlmConfig().apiKey) fail(503, '服务端未配置 LLM key，AI代理暂不可用')
    const task = await createTask(user.id, draft)
    return NextResponse.json({ task })
  } catch (e) {
    return errorResponse(e)
  }
}
