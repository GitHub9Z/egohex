import { NextResponse } from 'next/server'
import { getMe } from '@server/auth/service'

export const runtime = 'nodejs'

function bearerToken(req: Request): string | null {
  const h = req.headers.get('authorization')
  if (!h?.startsWith('Bearer ')) return null
  return h.slice(7).trim() || null
}

export async function GET(req: Request) {
  const result = await getMe(bearerToken(req))
  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return NextResponse.json(result)
}