import { NextResponse } from 'next/server'
import { createAccountFromTicket } from '@server/auth/service'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { ticket?: string; displayName?: string }
  const token = bearerTokenFromRequest(req)
  const current = token ? await getUserByToken(token) : null
  const result = await createAccountFromTicket(body.ticket ?? null, current?.id ?? null, body.displayName)
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json(result)
}
