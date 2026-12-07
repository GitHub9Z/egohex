import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import type { AccountUser } from '@server/auth/types'
import { mongoEnabled } from '@server/db/mongo'

/** 业务可预期的错误：message 会原样返回给前端 */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message)
  }
}

export function fail(status: number, message: string, extra?: Record<string, unknown>): never {
  throw new HttpError(status, message, extra)
}

/** 非 HttpError 只记日志，不把内部异常信息暴露给前端 */
export function errorResponse(e: unknown) {
  if (e instanceof HttpError) {
    return NextResponse.json({ error: e.message, ...e.extra }, { status: e.status })
  }
  console.error('[api]', e)
  return NextResponse.json({ error: '服务异常，请稍后重试' }, { status: 500 })
}

export async function readJson<T>(req: Request): Promise<Partial<T>> {
  return ((await req.json().catch(() => ({}))) ?? {}) as Partial<T>
}

export async function optionalUser(req: Request): Promise<AccountUser | null> {
  const token = bearerTokenFromRequest(req)
  return token ? getUserByToken(token) : null
}

export async function requireUser(req: Request): Promise<AccountUser> {
  const user = await optionalUser(req)
  if (!user) fail(401, '未登录')
  return user
}

export function requireMongo() {
  if (!mongoEnabled()) fail(503, '服务端未配置 MongoDB')
}

/** nginx 用 X-Real-IP 传真实客户端地址；X-Forwarded-For 取最后一跳，避免被客户端伪造的头部骗过 */
export function clientIp(req: Request): string {
  const real = req.headers.get('x-real-ip')?.trim()
  if (real) return real
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) {
    const parts = fwd.split(',').map((s) => s.trim()).filter(Boolean)
    if (parts.length) return parts[parts.length - 1]!
  }
  return 'unknown'
}
