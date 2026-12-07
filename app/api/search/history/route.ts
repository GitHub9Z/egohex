import { NextResponse } from 'next/server'
import { hideRecentQuery, listRecentQueries } from '@server/search/repository'
import { errorResponse, readJson, requireUser } from '@server/http'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    const user = await requireUser(req)
    return NextResponse.json({ queries: await listRecentQueries(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireUser(req)
    const { query } = await readJson<{ query: string }>(req)
    if (query) await hideRecentQuery(user.id, String(query))
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
