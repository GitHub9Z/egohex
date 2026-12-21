import { NextResponse } from 'next/server'
import { errorResponse, readJson, requireMongo, requireUser, fail } from '@server/http'
import { changeMarket, marketPage, tradeHistory } from '@server/pet/market'
import type { MarketAction } from '@/lib/jetSets'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function handle(req: Request) {
  try {
    requireMongo()
    const { id } = await requireUser(req)
    const headers = { 'Cache-Control': 'private, no-store' }
    if (req.method === 'GET') {
      const params = new URL(req.url).searchParams
      const history = params.get('history')
      return NextResponse.json(
        history
          ? await tradeHistory(history)
          : await marketPage(id, Number(params.get('page')), params.get('tier') ?? ''),
        { headers },
      )
    }
    const body = await readJson<MarketAction & { revision: number; userId: string }>(req)
    if (body.userId !== id) fail(409, '账号已切换，请刷新')
    const { action, setId, expectedPrice, revision } = body
    if (!action || !setId || expectedPrice === undefined || revision === undefined) fail(400, '缺少交易信息')
    return NextResponse.json(await changeMarket(id, { ...body, action, setId, expectedPrice, revision }), { headers })
  } catch (error) {
    return errorResponse(error)
  }
}
export { handle as GET, handle as POST }
