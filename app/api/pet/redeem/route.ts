import { NextResponse } from 'next/server'
import { errorResponse, requireMongo, requireUser, fail, readJson } from '@server/http'
import { getDb } from '@server/db/mongo'
import { scheduleCareerRefresh } from '@server/career'
import { redeemCode } from '@server/pet/cdk'
import { MINUTE, rateLimit } from '@server/rateLimit'
export async function POST(req: Request) {
  try {
    requireMongo()
    const { id } = await requireUser(req)
    if (!(await rateLimit('redeem:' + id, 8, MINUTE))) fail(429, '尝试次数过多，请稍后再试')
    const body = await readJson<{ userId: string; code: string }>(req)
    if (body.userId !== id) fail(409, '账号已切换，请刷新')
    const gift = await redeemCode(await getDb(), id, body.code)
    if (gift.influence) scheduleCareerRefresh(id)
    return NextResponse.json(gift, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (e) {
    return errorResponse(e)
  }
}
