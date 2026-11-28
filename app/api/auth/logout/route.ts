import { NextResponse } from 'next/server'
import { logout } from '@server/auth/service'

export const runtime = 'nodejs'

function bearerToken(req: Request): string | null {
  const h = req.headers.get('authorization')
  if (!h?.startsWith('Bearer ')) return null
  return h.slice(7).trim() || null
}

export async function POST(req: Request) {
  const result = await logout(bearerToken(req))
  return NextResponse.json(result)
}