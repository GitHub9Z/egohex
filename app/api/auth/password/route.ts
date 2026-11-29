import { NextResponse } from 'next/server'
import { loginOrRegisterWithPassword } from '@server/auth/passwordAuth'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    phone?: string
    password?: string
    displayName?: string
  }
  const result = await loginOrRegisterWithPassword(
    body.phone ?? '',
    body.password ?? '',
    body.displayName,
  )
  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json(result)
}