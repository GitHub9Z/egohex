import { NextResponse } from 'next/server'
import { errorResponse, readJson, requireMongo, requireUser, fail } from '@server/http'
import { claimTask, takeNotices } from '@server/pet/tasks'

export async function POST(req: Request) {
  try {
    requireMongo()
    const { id } = await requireUser(req)
    const body = await readJson<{ userId: string; action: string; key?: string }>(req)
    if (body.userId !== id) fail(409, '账号已切换，请刷新')
    const headers = { 'Cache-Control': 'private, no-store' }
    if (body.action === 'notices') return NextResponse.json(await takeNotices(id), { headers })
    if (body.action !== 'claim') fail(400, '无效操作')
    return NextResponse.json(await claimTask(id, body.key), { headers })
  } catch (e) {
    return errorResponse(e)
  }
}
