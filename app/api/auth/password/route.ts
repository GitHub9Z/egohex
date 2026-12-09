import { NextResponse } from 'next/server'
import { loginOrRegisterWithPassword } from '@server/auth/passwordAuth'
import { clientIp } from '@server/http'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  // 密码登录已下线，统一走短信验证码；仅本地测试脚本可显式开启
  if (process.env.ALLOW_PASSWORD_AUTH !== '1') {
    return NextResponse.json({ error: '密码登录已停用，请使用短信验证码登录' }, { status: 410 })
  }
  const body = (await req.json().catch(() => ({}))) as {
    phone?: string
    password?: string
    displayName?: string
    code?: string
  }
  const result = await loginOrRegisterWithPassword(
    body.phone ?? '',
    body.password ?? '',
    body.displayName,
    body.code,
    clientIp(req),
  )
  if ('error' in result) {
    return NextResponse.json(
      { error: result.error, ...(result.codeRequired ? { codeRequired: true } : {}) },
      { status: result.status },
    )
  }
  return NextResponse.json(result)
}
