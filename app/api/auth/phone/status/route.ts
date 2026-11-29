import { NextResponse } from 'next/server'
import { getPhoneRegistrationStatus } from '@server/auth/passwordAuth'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { phone?: string }
  const result = await getPhoneRegistrationStatus(body.phone ?? '')
  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json(result)
}