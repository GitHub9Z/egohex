import type { IncomingMessage, ServerResponse } from 'node:http'
import { sendSmsCode, verifySmsCode, getMe, logout } from './service'

async function readJson<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const text = Buffer.concat(chunks).toString() || '{}'
  return JSON.parse(text) as T
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function bearerToken(req: IncomingMessage): string | null {
  const h = req.headers.authorization
  if (!h?.startsWith('Bearer ')) return null
  return h.slice(7).trim() || null
}

export async function handleSendSms(req: IncomingMessage, res: ServerResponse) {
  const body = await readJson<{ phone?: string }>(req)
  const result = await sendSmsCode(body.phone ?? '')
  if ('error' in result) {
    sendJson(res, result.status, { error: result.error })
    return
  }
  sendJson(res, 200, result)
}

export async function handleVerifySms(req: IncomingMessage, res: ServerResponse) {
  const body = await readJson<{ phone?: string; code?: string; displayName?: string }>(req)
  const result = await verifySmsCode(body.phone ?? '', body.code ?? '', body.displayName)
  if ('error' in result) {
    sendJson(res, result.status, { error: result.error })
    return
  }
  sendJson(res, 200, result)
}

export async function handleMe(req: IncomingMessage, res: ServerResponse) {
  const result = await getMe(bearerToken(req))
  if ('error' in result) {
    sendJson(res, result.status, { error: result.error })
    return
  }
  sendJson(res, 200, result)
}

export async function handleLogout(req: IncomingMessage, res: ServerResponse) {
  const result = await logout(bearerToken(req))
  sendJson(res, 200, result)
}