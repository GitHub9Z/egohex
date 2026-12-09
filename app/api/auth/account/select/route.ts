import { NextResponse } from 'next/server'
import { selectAccount } from '@server/auth/service'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { ticket?: string; accountId?: string }
  const result = await selectAccount(body.ticket ?? '', body.accountId ?? '')
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json(result)
}
