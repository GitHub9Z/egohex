import { NextResponse } from 'next/server'
import { errorResponse, readJson, requireMongo, requireUser, fail } from '@server/http'
import { claimInterest } from '@server/pet/interest'
import { starProgress } from '@server/pet/rewards'
import { claimTask, takeNotices } from '@server/pet/tasks'

export async function POST(req: Request) {
  try {
    requireMongo()
    const { id } = await requireUser(req)
    const body = await readJson<{
      userId: string
      action: string
      key?: string
      version?: number
      init?: boolean
    }>(req)
    if (body.userId !== id) fail(409, '账号已切换，请刷新')
    const headers = { 'Cache-Control': 'private, no-store' }
    if (body.action === 'interest') return NextResponse.json(await claimInterest(id, body.version), { headers })
    if (body.action === 'notices') {
      if (body.init === true) await starProgress(id)
      return NextResponse.json(await takeNotices(id), { headers })
    }
    if (body.action !== 'claim') fail(400, '无效操作')
    return NextResponse.json(await claimTask(id, body.key), { headers })
  } catch (e) {
    return errorResponse(e)
  }
}
