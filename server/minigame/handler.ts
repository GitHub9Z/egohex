import { NextResponse } from 'next/server'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { clientIp, errorResponse, fail, requireMongo } from '@server/http'
import { bearerTokenFromRequest } from '@server/auth/request'
import { MINUTE, rateLimit } from '@server/rateLimit'
import { authorize, login, configured, verifiedIdentity } from '@server/minigame/login'
import { openGame, play, setIdentity } from '@server/minigame/store'
import { legacyBalance } from '@server/minigame/balance'
import type { GameReply, MiniPlatform, RequestBody } from '@/lib/miniGame'

const headers = { 'Cache-Control': 'private, no-store' }
const maxBytes = 65536

export function readiness(platform: MiniPlatform) {
  const ready = mongoEnabled() && configured(platform)
  return NextResponse.json({ service: 'xiaopenyou', protocol: 1, client: '1.9.0', ready }, { headers })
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

export async function handleGame(req: Request, platform: MiniPlatform) {
  try {
    requireMongo()
    const body = await readCommand(req)
    const respond = (data: GameReply) => {
      if (data.balance && req.headers.get('x-mini-income') !== '1') data.balance = legacyBalance(data.balance)
      return NextResponse.json(data, { headers })
    }
    const db = await getDb()
    if (body.op === 'login') {
      if (!(await rateLimit('minigame:login:' + clientIp(req), 60, MINUTE))) fail(429, '请稍后登录')
      const { account, token } = await login(db, body.code, undefined, platform)
      return respond({ ...(await openGame(db, account, Date.now(), platform, body.apprenticeCode)), token })
    }
    const token = bearerTokenFromRequest(req)
    const account = await authorize(db, token, platform)
    if (!(await rateLimit('minigame:play:' + account, 120, MINUTE))) fail(429, '操作太快，请稍后重试')
    if (
      body.op === 'mentors' &&
      body.command?.action === 'invite' &&
      !(await rateLimit('minigame:invite:' + account, 5, MINUTE))
    )
      fail(429, '请稍后邀请')
    if (body.op === 'identity') {
      const identity =
        body.proof === null ? null : await verifiedIdentity(db, token!, account, platform, body.proof)
      return respond(await setIdentity(db, account, identity, body.atLogin === true && !!identity))
    }
    return respond(await play(db, account, body))
  } catch (error) {
    return errorResponse(error)
  }
}
