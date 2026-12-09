import { NextResponse } from 'next/server'
import { getBlogAgentConfig, setBlogAgentEnabled } from '@server/agent/blogAgent'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const cfg = await getBlogAgentConfig(user.id)
    return NextResponse.json({ enabled: Boolean(cfg?.enabled) })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function PUT(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ enabled?: boolean }>(req)
    await setBlogAgentEnabled(user.id, Boolean(body.enabled))
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
