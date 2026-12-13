import { NextResponse } from 'next/server'
import { userByApiKey } from '@server/apiKeys/store'
import { getUserCard } from '@server/profile/cardRepository'
import { updateProfileCard, type ProfileCardUpdate } from '@server/profile/updateCard'
import { toClientUserCard } from '@server/sanitize/clientFacing'
import { rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function bearer(req: Request): string {
  const auth = req.headers.get('authorization') ?? ''
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim()
  return (req.headers.get('x-api-key') ?? '').trim()
}

export async function GET(req: Request) {
  const who = await userByApiKey(bearer(req))
  if (!who) return NextResponse.json({ error: 'AccessKey 无效或已撤销' }, { status: 401 })
  const card = await getUserCard(who.userId)
  return NextResponse.json({ userId: who.userId, card: card ? toClientUserCard(card) : null })
}

export async function PATCH(req: Request) {
  const who = await userByApiKey(bearer(req))
  if (!who) return NextResponse.json({ error: 'AccessKey 无效或已撤销' }, { status: 401 })
  if (!(await rateLimit(`ai-profile:${who.userId}`, 60, 60 * 60 * 1000))) {
    return NextResponse.json({ error: '资料更新太频繁' }, { status: 429 })
  }
  const body = (await req.json().catch(() => ({}))) as ProfileCardUpdate
  try {
    return NextResponse.json({ card: await updateProfileCard(who.userId, body) })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '更新资料失败' }, { status: 400 })
  }
}

export const PUT = PATCH

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, X-API-Key, Content-Type',
      'Access-Control-Allow-Methods': 'GET, PATCH, PUT, OPTIONS',
    },
  })
}
