import { NextResponse } from 'next/server'
import { createApiKey, listApiKeys } from '@server/apiKeys/store'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json({ keys: await listApiKeys(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const { name } = await readJson<{ name?: string }>(req)
    const created = await createApiKey(user.id, name ?? 'Doubao / AI')
    return NextResponse.json({ key: created })
  } catch (e) {
    return errorResponse(e)
  }
}
