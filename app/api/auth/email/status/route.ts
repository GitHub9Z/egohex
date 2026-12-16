import { NextResponse } from 'next/server'
import { getEmailRegistrationStatus } from '@server/auth/service'
import { clientIp } from '@server/http'

export const runtime = 'nodejs'
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { email?: string }
  const result = await getEmailRegistrationStatus(body.email ?? '', clientIp(req))
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json(result)
}
