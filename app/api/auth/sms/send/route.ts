import { NextResponse } from 'next/server'
import { sendSmsCode } from '@server/auth/service'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { phone?: string }
  const result = await sendSmsCode(body.phone ?? '')
  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json(result)
}