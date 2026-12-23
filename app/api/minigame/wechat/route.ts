import { NextResponse } from 'next/server'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { clientIp, errorResponse, fail, requireMongo } from '@server/http'
import { bearerTokenFromRequest } from '@server/auth/request'
import { MINUTE, rateLimit } from '@server/rateLimit'
import { authorize, login } from '@server/minigame/login'
import { openGame, play } from '@server/minigame/store'
import type { RequestBody } from '@/lib/miniGame'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }
const maxBytes = 65536

export function GET() {
  const ready = mongoEnabled() && !!process.env.WECHAT_MINIGAME_SECRET?.trim()
  return NextResponse.json({ service: 'xiaopenyou', protocol: 1, client: '1.6.0', ready }, { headers })
}

async function readCommand(req: Request): Promise<RequestBody> {
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) fail(415, '需要 JSON')
  if (Number(req.headers.get('content-length')) > maxBytes) fail(413, '记录过长')
  const reader = req.body?.getReader()
  if (!reader) fail(400, '缺少请求')
  const pieces: Uint8Array[] = []
  let bytes = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.length
    if (bytes > maxBytes) {
      await reader.cancel()
      fail(413, '记录过长')
    }
    pieces.push(value)
  }
  let body
  try {
    body = JSON.parse(Buffer.concat(pieces).toString())
  } catch {
    fail(400, '请求格式错误')
  }
  if (!body || typeof body.op !== 'string') fail(400, '无效操作')
  return body
}

export async function POST(req: Request) {
  try {
    requireMongo()
    const body = await readCommand(req)
    const db = await getDb()
    if (body.op === 'login') {
      if (!(await rateLimit('minigame:login:' + clientIp(req), 60, MINUTE))) fail(429, '请稍后登录')
      const { account, token } = await login(db, body.code)
      return NextResponse.json({ ...(await openGame(db, account)), token }, { headers })
    }
    const account = await authorize(db, bearerTokenFromRequest(req))
    if (!(await rateLimit('minigame:play:' + account, 120, MINUTE))) fail(429, '操作太快，请稍后重试')
    return NextResponse.json(await play(db, account, body), { headers })
  } catch (error) {
    return errorResponse(error)
  }
}
