import { NextResponse } from 'next/server'
import { errorResponse, readJson, requireMongo, requireUser, fail } from '@server/http'
import { changeBeast, getBeast, type BeastCommand } from '@server/pet/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function handle(req: Request) {
  try {
    requireMongo()
    const { id } = await requireUser(req)
    const headers = { 'Cache-Control': 'private, no-store' }
    if (req.method === 'GET') return NextResponse.json(await getBeast(id), { headers })
    const body = await readJson<BeastCommand & { userId: string }>(req)
    if (body.userId !== id) fail(409, '账号已切换，请刷新')
    return NextResponse.json(await changeBeast(id, body, req.method === 'POST'), { headers })
  } catch (error) {
    return errorResponse(error)
  }
}

export { handle as GET, handle as PUT, handle as POST }
