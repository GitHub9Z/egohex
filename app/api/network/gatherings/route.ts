import { NextResponse } from 'next/server'
import { errorResponse, readJson, requireMongo, requireUser, fail } from '@server/http'
import { HOUR, MINUTE, rateLimit } from '@server/rateLimit'
import { gatherings } from '@server/network/gatherings'

export async function POST(req: Request) {
  try {
    requireMongo()
    const { id } = await requireUser(req)
    const body = await readJson<{ userId: string }>(req)
    if (body.userId !== id) fail(409, '账号已切换，请刷新')
    if (
      !(await rateLimit('gatherings:min:' + id, 5, MINUTE)) ||
      !(await rateLimit('gatherings:hour:' + id, 24, HOUR))
    )
      fail(429, '组局次数较多，请稍后再试')
    return NextResponse.json(await gatherings(id), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    return errorResponse(e)
  }
}
