import { NextResponse } from 'next/server'
import { verifySmsCode } from '@server/auth/service'
import { clientIp } from '@server/http'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    phone?: string
    code?: string
    displayName?: string
  }
  const result = await verifySmsCode(body.phone ?? '', body.code ?? '', body.displayName, clientIp(req))
  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json(result)
}
