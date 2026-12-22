import { NextResponse } from 'next/server'
import { errorResponse, readJson, requireMongo, requireUser, fail } from '@server/http'
import { readExhibit, changeVault } from '@server/pet/treasures'
import type { VaultAction, TreasureId } from '@/lib/treasures'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
async function handle(req: Request) {
  try {
    requireMongo()
    const { id } = await requireUser(req)
    const headers = { 'Cache-Control': 'private, no-store' }
    if (req.method === 'GET') return NextResponse.json(await readExhibit(id), { headers })
    const body = await readJson<{
      userId: string
      version: number
      id: TreasureId
      action: VaultAction['action']
    }>(req)
    if (body?.userId !== id) fail(409, '账号已切换，请刷新')
    const { action, version } = body
    if (typeof version !== 'number') fail(400, '无效的展示柜版本')
    if (action === 'claim') return NextResponse.json(await changeVault(id, { action, version }), { headers })
    if (!body.id || (action !== 'display' && action !== 'remove' && action !== 'sell'))
      fail(400, '无效的宝物操作')
    return NextResponse.json(await changeVault(id, { action, version, id: body.id }), { headers })
  } catch (error) {
    return errorResponse(error)
  }
}
export { handle as GET, handle as POST }
