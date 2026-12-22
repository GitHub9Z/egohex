import { NextResponse } from 'next/server'
import { errorResponse, readJson, requireMongo, requireUser, fail } from '@server/http'
import { startRun, finishRun, claimRun } from '@server/pet/jetRun'
import { logLaunch } from '@server/pet/runLog'
import type { Trace } from '@/lib/jetRun'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    requireMongo()
    const { id } = await requireUser(req)
    if (Number(req.headers.get('content-length')) > 32768) fail(413, '飞行记录过长')
    const body = await readJson<{ userId: string; action: string; trace: Trace; id: string; track: number }>(req)
    if (body.userId !== id) fail(409, '账号已切换，请刷新')
    const headers = { 'Cache-Control': 'private, no-store' }
    if (body.action === 'start') return NextResponse.json(await startRun(id), { headers })
    if (body.action === 'launch' && body.id && typeof body.track === 'number') {
      if (!(await logLaunch(id, body.id, body.track))) fail(409, '本局已失效，请重新开局')
      return NextResponse.json({ ok: true }, { headers })
    }
    if (body.action === 'claim' && body.id) return NextResponse.json(await claimRun(id, body.id), { headers })
    if ((body.action !== 'finish' && body.action !== 'checkpoint') || !body.trace) fail(400, '无效的飞行记录')
    return NextResponse.json(await finishRun(id, body.trace, new Date(), body.action === 'checkpoint'), { headers })
  } catch (error) {
    return errorResponse(error)
  }
}
