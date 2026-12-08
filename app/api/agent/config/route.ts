import { NextResponse } from 'next/server'
import { deleteAgentConfig, getAgentConfig, saveAgentConfig } from '@server/agent/config'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const cfg = await getAgentConfig(user.id)
    return NextResponse.json({
      configured: Boolean(cfg),
      enabled: cfg?.enabled ?? false,
      botId: cfg?.botId ?? '',
      provider: 'coze',
    })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function PUT(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ botId?: string; apiKey?: string; enabled?: boolean }>(req)
    await saveAgentConfig(user.id, body)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function DELETE(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    await deleteAgentConfig(user.id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
